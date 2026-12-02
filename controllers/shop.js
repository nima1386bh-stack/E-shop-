const mongoose = require("mongoose");
const Product = require("../models/product");
const Order = require("../models/orders");

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// بازگشت به همان صفحه‌ای که کاربر از آن آمده؛ فقط اگر مربوط به همین سایت باشد (جلوگیری از open redirect)
const safeBackUrl = (req) => {
  try {
    const ref = new URL(req.get("Referrer") || "");
    if (ref.host === req.get("host")) return ref.pathname + ref.search;
  } catch (e) {
    /* ignore */
  }
  return "/shop";
};

const getAllProducts = async (req, res) => {
  const products = await Product.find().sort({ prDate: -1 });
  res.render("shop/index", {
    pageTitle: "فروشگاه الکترونیک",
    path: "/shop",
    products,
    showHero: true,
  });
};

const getProductList = async (req, res) => {
  const q = (req.query.q || "").trim();
  const filter = q
    ? { name: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } }
    : {};
  const products = await Product.find(filter).sort({ prDate: -1 });
  res.render("shop/index", {
    pageTitle: "محصولات",
    path: "/shop/product-list",
    products,
    q,
    showHero: false,
  });
};

const getProductDetails = async (req, res) => {
  const productId = req.params.productId;
  // آی‌دی نامعتبر یا محصول حذف‌شده قبلاً باعث کرش قالب می‌شد
  const product = isValidId(productId) ? await Product.findById(productId) : null;
  if (!product) {
    return res.status(404).render("error", {
      pageTitle: "محصول پیدا نشد",
      code: 404,
      message: "این محصول وجود ندارد یا حذف شده است.",
    });
  }
  res.render("shop/product-details", {
    pageTitle: product.name,
    path: "/shop/product-details",
    productDetail: product,
  });
};

const postCart = async (req, res) => {
  const product = isValidId(req.body.cartId) ? await Product.findById(req.body.cartId) : null;
  if (!product) {
    req.flash("error", "محصول پیدا نشد.");
    return res.redirect("/shop");
  }
  await req.user.addToCart(product);
  req.flash("success", `«${product.name}» به سبد خرید اضافه شد`);
  res.redirect(safeBackUrl(req));
};

// کمک‌تابع: آیتم‌های سبد همراه با اطلاعات محصول (آیتم‌های مربوط به محصول حذف‌شده نادیده گرفته می‌شوند)
const loadCart = async (user) => {
  await user.populate("cart.items.productId");
  const items = user.cart.items.filter((i) => i.productId);
  const total = items.reduce((s, i) => s + i.productId.price * i.quantity, 0);
  return { items, total };
};

const getCart = async (req, res) => {
  const { items, total } = await loadCart(req.user);
  res.render("shop/cart", {
    pageTitle: "سبد خرید",
    path: "/shop/cart",
    items,
    total,
  });
};

const postChangeQuantity = async (req, res) => {
  const delta = req.body.action === "inc" ? 1 : -1;
  if (isValidId(req.body.productId)) {
    await req.user.changeQuantity(req.body.productId, delta);
  }
  res.redirect("/shop/cart");
};

const postDeleteCartItem = async (req, res) => {
  if (isValidId(req.body.deleted_item)) {
    await req.user.removeCartItem(req.body.deleted_item);
    req.flash("success", "محصول از سبد خرید حذف شد");
  }
  res.redirect("/shop/cart");
};

const postOrder = async (req, res) => {
  const { items } = await loadCart(req.user);
  if (items.length === 0) {
    req.flash("error", "سبد خرید شما خالی است.");
    return res.redirect("/shop/cart");
  }

  const products = items.map((item) => ({
    quantity: item.quantity,
    product: { ...item.productId._doc },
  }));

  // قبلاً order.save() منتظر نمی‌ماند و بعد صفحه‌ی orders بدون متغیر orders رندر می‌شد (کرش)
  await new Order({
    user: { name: req.user.userName, userId: req.user._id },
    products,
  }).save();
  await req.user.clearCart();

  req.flash("success", "سفارش شما با موفقیت ثبت شد");
  res.redirect("/shop/getOrder");
};

const getOrders = async (req, res) => {
  const orders = await Order.find({ "user.userId": req.user._id }).sort({ _id: -1 });
  res.render("shop/orders", {
    pageTitle: "سفارش‌های من",
    path: "/shop/order",
    orders,
  });
};

module.exports = {
  getAllProducts,
  getProductDetails,
  getProductList,
  getCart,
  postCart,
  postChangeQuantity,
  postDeleteCartItem,
  postOrder,
  getOrders,
};
