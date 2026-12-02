/**
 * تست دودی (smoke test) بدون نیاز به MongoDB:
 * مدل‌ها با یک دیتابیس درون‌حافظه‌ای شبیه‌سازی می‌شوند تا همه‌ی مسیرها، قالب‌ها،
 * CSRF و سشن‌ها واقعاً اجرا شوند.   اجرا:  npm test
 */
const assert = require("assert");
const mongoose = require("mongoose");
const User = require("../models/user");
const Product = require("../models/product");
const Order = require("../models/orders");

// ---------- دیتابیس جعلی ----------
// هر سند به‌صورت snapshot (JSON) ذخیره می‌شود و در هر درخواست یک نمونه‌ی تازه hydrate می‌شود،
// دقیقاً مثل رفتار واقعی MongoDB (هر درخواست، شیء مستقل خودش را دارد).
const db = { User: [], "E-shop": [], order: [] };
const colOf = (m) => db[m.modelName];
const getPath = (o, p) => p.split(".").reduce((x, k) => (x == null ? x : x[k]), o);
const match = (doc, filter) =>
  Object.entries(filter).every(([k, c]) => {
    if (k === "$or") return c.some((f) => match(doc, f));
    const v = getPath(doc, k);
    if (c && typeof c === "object" && !(c instanceof RegExp) && !c._bsontype && !(c.toHexString)) {
      if ("$gt" in c) return v != null && +new Date(v) > c.$gt;
      if ("$exists" in c) return c.$exists ? v !== undefined : v === undefined;
      if ("$regex" in c) return new RegExp(c.$regex, c.$options).test(v);
    }
    if (c === null) return v == null;
    return String(v) === String(c);
  });
class Q {
  constructor(a) { this.a = a; }
  sort() { return this; }
  then(r, j) { return Promise.resolve(this.a).then(r, j); }
}
for (const M of [User, Product, Order]) {
  const hyd = (o) => (o ? M.hydrate(JSON.parse(JSON.stringify(o))) : null);
  M.find = (f = {}) => new Q(colOf(M).filter((d) => match(d, f)).map(hyd));
  M.findOne = (f) => Promise.resolve(hyd(colOf(M).find((d) => match(d, f))));
  M.findById = (id) => Promise.resolve(hyd(colOf(M).find((d) => String(d._id) === String(id))));
  M.findByIdAndDelete = (id) => {
    const i = colOf(M).findIndex((d) => String(d._id) === String(id));
    if (i >= 0) colOf(M).splice(i, 1);
    return Promise.resolve(null);
  };
}
mongoose.Model.prototype.save = async function () {
  await this.validate();
  const col = colOf(this.constructor);
  const snap = JSON.parse(JSON.stringify(this.toObject({ depopulate: true })));
  const i = col.findIndex((d) => String(d._id) === String(snap._id));
  if (i >= 0) col[i] = snap;
  else col.push(snap);
  return this;
};
mongoose.Model.prototype.populate = async function (path) {
  if (path === "cart.items.productId") {
    this.cart.items.forEach((it) => {
      const p = db["E-shop"].find((x) => String(x._id) === String(it.productId));
      it.productId = p ? Product.hydrate(JSON.parse(JSON.stringify(p))) : null;
    });
  }
  return this;
};

// ---------- کلاینت HTTP با کوکی ----------
const { buildApp } = require("../app");
const app = buildApp(undefined);
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let cookie = "";
let csrf = "";
async function req(method, url, body, opts = {}) {
  const headers = { cookie };
  let payload;
  if (body) {
    headers["content-type"] = "application/x-www-form-urlencoded";
    payload = new URLSearchParams(opts.noCsrf ? body : { _csrf: csrf, ...body }).toString();
  }
  const res = await fetch(base + url, { method, headers, body: payload, redirect: "manual" });
  const set = res.headers.getSetCookie();
  if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
  const text = await res.text();
  const m = text.match(/name="_csrf" value="([^"]+)"/);
  if (m) csrf = m[1];
  return { status: res.status, loc: res.headers.get("location"), text };
}
const get = (u) => req("GET", u);
const post = (u, b, o) => req("POST", u, b || {}, o);

let n = 0;
const ok = (name, cond, extra = "") => {
  n++;
  assert.ok(cond, `FAILED: ${name} ${extra}`);
  console.log(`  ✓ ${name}`);
};

(async () => {
  console.log("— عمومی —");
  let r = await get("/");
  ok("/ به /shop ریدایرکت می‌شود", r.status === 302 && r.loc === "/shop");
  r = await get("/shop");
  ok("صفحه‌ی فروشگاه رندر می‌شود", r.status === 200 && r.text.includes("محصولی پیدا نشد"));
  r = await get("/nope");
  ok("۴۰۴ زیبا", r.status === 404 && r.text.includes("صفحه پیدا نشد"));
  r = await get("/shop/product-details/not-an-id");
  ok("آی‌دی نامعتبر محصول ۴۰۴ می‌دهد (کرش نمی‌کند)", r.status === 404);
  r = await post("/postLogin", { email: "a@a.com", password: "x" }, { noCsrf: true });
  ok("درخواست بدون CSRF با ۴۰۳ رد می‌شود و صفحه‌ی خطا رندر می‌شود", r.status === 403 && r.text.includes("نامعتبر"));

  console.log("— محافظت مسیرها —");
  await get("/getLogin"); // گرفتن توکن CSRF (صفحه‌ی مهمان فرم ندارد)
  for (const u of ["/shop/cart", "/shop/getOrder", "/admin/add-product", "/admin/admin-products"]) {
    r = await get(u);
    ok(`GET ${u} بدون ورود → /getLogin`, r.status === 302 && r.loc === "/getLogin");
  }
  r = await post("/admin/add-product", { product_name: "x" });
  ok("POST افزودن محصول بدون ورود مسدود است", r.status === 302 && r.loc === "/getLogin");
  r = await post("/shop/postOrder");
  ok("POST ثبت سفارش بدون ورود مسدود است", r.status === 302 && r.loc === "/getLogin");

  console.log("— ثبت‌نام و ورود —");
  await get("/getSignUp");
  r = await post("/postSignUp", { user_name: "ali", email: "a@a.com", password: "123456", re_password: "123456" });
  ok("نام کاربری کوتاه رد می‌شود", r.loc === "/getSignUp");
  r = await post("/postSignUp", { user_name: "alireza", email: "a@a.com", password: "123456", re_password: "999999" });
  ok("ناهماهنگی تکرار رمز رد می‌شود", r.loc === "/getSignUp");
  r = await get("/getSignUp");
  ok("پیام خطا در صفحه نمایش داده می‌شود", r.text.includes("یکسان نیستند"));
  r = await post("/postSignUp", { user_name: "alireza", email: "a@a.com", password: "123456", re_password: "123456" });
  ok("ثبت‌نام موفق → /getLogin", r.loc === "/getLogin" && db.User.length === 1);
  ok("رمز هش شده است", db.User[0].password !== "123456" && db.User[0].password.startsWith("$2"));
  r = await get("/getLogin");
  ok("پیام موفقیت ثبت‌نام نمایش داده می‌شود", r.text.includes("ثبت‌نام با موفقیت"));
  r = await post("/postSignUp", { user_name: "alireza", email: "a@a.com", password: "123456", re_password: "123456" });
  ok("ثبت‌نام تکراری رد می‌شود", r.loc === "/getSignUp" && db.User.length === 1);
  r = await post("/postLogin", { email: "a@a.com", password: "wrong" });
  ok("رمز اشتباه پاسخ می‌دهد (قبلاً معلق می‌ماند)", r.status === 302 && r.loc === "/getLogin");
  r = await get("/getLogin");
  ok("پیام رمز اشتباه نمایش داده می‌شود", r.text.includes("اشتباه"));
  r = await post("/postLogin", { email: "nobody@a.com", password: "x" });
  ok("کاربر ناشناس → ثبت‌نام", r.loc === "/getSignUp");
  r = await post("/postLogin", { email: "a@a.com", password: "123456" });
  ok("ورود موفق", r.status === 302 && r.loc === "/shop");
  r = await get("/shop");
  ok("پس از ورود منوی کاربر و پیام خوش‌آمد", r.text.includes("سبد خرید") && r.text.includes("با موفقیت وارد شدید"));

  console.log("— مدیریت محصول —");
  r = await post("/admin/add-product", { product_name: "هدفون بلوتوثی", product_price: "1500000", product_image_url: "https://x.test/a.jpg", product_description: "صدای عالی" });
  ok("افزودن محصول (قبلاً به‌خاطر userId ذخیره نمی‌شد)", r.loc === "/admin/admin-products" && db["E-shop"].length === 1);
  r = await post("/admin/add-product", { product_name: "بد", product_price: "abc", product_image_url: "u", product_description: "d" });
  ok("قیمت نامعتبر خطای ولیدیشن می‌دهد نه کرش", r.loc === "/admin/add-product" && db["E-shop"].length === 1);
  const pid = db["E-shop"][0]._id.toString();
  r = await get("/admin/admin-products");
  ok("لیست مدیریت محصول", r.status === 200 && r.text.includes("هدفون بلوتوثی"));
  r = await get(`/admin/admin-edit-product/${pid}?edit=true`);
  ok("فرم ویرایش با نام چندکلمه‌ای کامل پر می‌شود", r.status === 200 && r.text.includes('value="هدفون بلوتوثی"'));
  r = await post("/admin/admin-edit-product", { edt_product_id: pid, product_name: "هدفون پرو", product_price: "2000000", product_image_url: "https://x.test/b.jpg", product_description: "بهتر" });
  ok("ویرایش محصول", r.loc === "/admin/admin-products" && db["E-shop"][0].name === "هدفون پرو");
  r = await get("/admin/admin-edit-product/zzz?edit=true");
  ok("ویرایش محصول ناموجود کرش نمی‌کند", r.status === 302);

  console.log("— فروشگاه، سبد، سفارش —");
  r = await get("/shop/product-list?q=پرو");
  ok("جستجو", r.text.includes("هدفون پرو"));
  r = await get(`/shop/product-details/${pid}`);
  ok("جزئیات محصول", r.status === 200 && r.text.includes("هدفون پرو") && r.text.includes("افزودن به سبد"));
  await post("/shop/cart", { cartId: pid });
  r = await post("/shop/cart", { cartId: pid });
  ok("افزودن به سبد", r.status === 302);
  r = await get("/shop/cart");
  ok("سبد: تعداد ۲ و جمع کل درست", r.status === 200 && r.text.includes("۲") && r.text.includes("۴٬۰۰۰٬۰۰۰"));
  ok("فرم ثبت سفارش توکن CSRF دارد", /action="\/shop\/postOrder"[\s\S]{0,120}name="_csrf"/.test(r.text));
  await post("/shop/cart/change_quantity", { productId: pid, action: "dec" });
  ok("کاهش تعداد", db.User[0].cart.items[0].quantity === 1);
  await post("/shop/cart/change_quantity", { productId: pid, action: "inc" });
  ok("افزایش تعداد", db.User[0].cart.items[0].quantity === 2);
  r = await post("/shop/postOrder");
  ok("ثبت سفارش → صفحه‌ی سفارش‌ها (قبلاً کرش می‌کرد)", r.loc === "/shop/getOrder" && db.order.length === 1);
  ok("سبد پس از سفارش خالی شد", db.User[0].cart.items.length === 0);
  r = await get("/shop/getOrder");
  ok("صفحه‌ی سفارش‌ها", r.status === 200 && r.text.includes("هدفون پرو") && r.text.includes("۴٬۰۰۰٬۰۰۰"));
  r = await post("/shop/postOrder");
  ok("سفارش با سبد خالی رد می‌شود", r.loc === "/shop/cart" && db.order.length === 1);
  r = await get("/shop/cart");
  ok("سبد خالی", r.text.includes("سبد خرید شما خالی است"));

  console.log("— حذف محصول از سبد و فروشگاه —");
  await post("/shop/cart", { cartId: pid });
  await post("/shop/cart/delete_cart_item", { deleted_item: pid });
  ok("حذف از سبد", db.User[0].cart.items.length === 0);
  await post("/shop/cart", { cartId: pid });
  r = await post("/admin/admin-delete-product", { productId: pid });
  ok("حذف محصول", db["E-shop"].length === 0);
  r = await get("/shop/cart");
  ok("سبدِ دارای محصول حذف‌شده کرش نمی‌کند", r.status === 200 && r.text.includes("سبد خرید شما خالی است"));

  console.log("— بازیابی رمز —");
  r = await post("/postReset", { email: "no@a.com" });
  ok("ایمیل ناموجود", r.loc === "/getReset");
  r = await post("/postReset", { email: "a@a.com" });
  const tok = db.User[0].resetToken;
  ok("ساخت توکن و ریدایرکت (بدون خطای headers sent)", r.status === 302 && tok && tok.length === 64);
  r = await get(`/getResetPassword/${tok}`);
  ok("فرم رمز جدید", r.status === 200 && r.text.includes('name="userId"') && r.text.includes('name="returnedToken"'));
  r = await get("/getResetPassword/badtoken");
  ok("توکن نامعتبر کرش نمی‌کند", r.status === 302 && r.loc === "/getReset");
  r = await post("/postNewPassword", { password: "newpass1", userId: db.User[0]._id.toString(), returnedToken: tok });
  ok("رمز جدید ذخیره می‌شود", r.loc === "/getLogin" && !db.User[0].resetToken);

  console.log("— خروج و ورود با رمز جدید —");
  r = await post("/postLogout");
  ok("خروج", r.loc === "/shop");
  r = await get("/shop/cart");
  ok("پس از خروج دسترسی بسته است", r.loc === "/getLogin");
  await get("/getLogin"); // سشن جدید بعد از خروج → توکن CSRF جدید
  r = await post("/postLogin", { email: "a@a.com", password: "123456" });
  ok("رمز قدیمی دیگر کار نمی‌کند", r.loc === "/getLogin");
  r = await post("/postLogin", { email: "a@a.com", password: "newpass1" });
  ok("ورود با رمز جدید", r.loc === "/shop");

  console.log(`\n${n} تست موفق ✔`);
  server.close();
  process.exit(0);
})().catch((e) => {
  console.error("\n✘", e.message);
  server.close();
  process.exit(1);
});
