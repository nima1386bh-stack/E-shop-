const mongoose = require("mongoose");
const Product = require("../models/product");

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

// محصولات بدون صاحب (ساخته‌شده با نسخه‌ی قدیمی) هم برای ادمین قابل مدیریت‌اند
const ownedFilter = (user) => ({
  $or: [{ userId: user._id }, { userId: { $exists: false } }, { userId: null }],
});

const canManage = (product, user) =>
  !product.userId || product.userId.toString() === user._id.toString();

const getAddProduct = (req, res) => {
  res.render("admin/add-product", {
    path: "/admin/add-product",
    pageTitle: "افزودن محصول",
    editMode: false,
    foundProduct: null,
  });
};

const postAddProduct = async (req, res) => {
  const { product_name, product_price, product_image_url, product_description } = req.body;

  try {
    // userId قبلاً ست نمی‌شد ولی در اسکیما required بود؛ در نتیجه هیچ محصولی ذخیره نمی‌شد
    await new Product({
      name: product_name,
      price: product_price,
      imageUrl: product_image_url,
      description: product_description,
      userId: req.user._id,
    }).save();
  } catch (err) {
    if (err.name === "ValidationError") {
      req.flash("error", "همه‌ی فیلدها را درست پر کنید (قیمت باید عدد باشد).");
      return res.redirect("/admin/add-product");
    }
    throw err;
  }

  req.flash("success", "محصول با موفقیت اضافه شد");
  // قبلاً رندر مستقیم صفحه‌ی index انجام می‌شد (و با رفرش، محصول دوباره ثبت می‌شد)
  res.redirect("/admin/admin-products");
};

const getAdminProducts = async (req, res) => {
  const products = await Product.find(ownedFilter(req.user)).sort({ prDate: -1 });
  res.render("admin/admin-products", {
    pageTitle: "مدیریت محصولات",
    path: "/admin/admin-products",
    adminProds: products,
  });
};

const getEditProduct = async (req, res) => {
  const productId = req.params.productId;
  const prod = isValidId(productId) ? await Product.findById(productId) : null;

  // قبلاً بعد از redirect کد ادامه پیدا می‌کرد (return نبود) و صفحه کرش می‌کرد
  if (!prod || !canManage(prod, req.user)) {
    req.flash("error", "محصول پیدا نشد.");
    return res.redirect("/admin/admin-products");
  }

  res.render("admin/add-product", {
    pageTitle: `ویرایش: ${prod.name}`,
    foundProduct: prod,
    path: "/admin/edit-product",
    editMode: true,
  });
};

const postEditProduct = async (req, res) => {
  const { edt_product_id, product_name, product_price, product_image_url, product_description } =
    req.body;

  const product = isValidId(edt_product_id) ? await Product.findById(edt_product_id) : null;
  if (!product || !canManage(product, req.user)) {
    req.flash("error", "محصول پیدا نشد یا اجازه‌ی ویرایش ندارید.");
    return res.redirect("/admin/admin-products");
  }

  product.name = product_name;
  product.price = product_price;
  product.imageUrl = product_image_url;
  product.description = product_description;
  if (!product.userId) product.userId = req.user._id;

  try {
    await product.save();
  } catch (err) {
    if (err.name === "ValidationError") {
      req.flash("error", "همه‌ی فیلدها را درست پر کنید (قیمت باید عدد باشد).");
      return res.redirect(`/admin/admin-edit-product/${edt_product_id}?edit=true`);
    }
    throw err;
  }

  req.flash("success", "محصول با موفقیت ویرایش شد");
  res.redirect("/admin/admin-products");
};

// حذف باید POST باشد (حذف با لینک GET هم ناامن است هم با پیش‌بارگذاری مرورگر می‌تواند اجرا شود)
const postDeleteProduct = async (req, res) => {
  const productId = req.body.productId;
  const product = isValidId(productId) ? await Product.findById(productId) : null;

  if (!product || !canManage(product, req.user)) {
    req.flash("error", "محصول پیدا نشد یا اجازه‌ی حذف ندارید.");
    return res.redirect("/admin/admin-products");
  }

  await Product.findByIdAndDelete(productId);
  req.flash("success", "محصول حذف شد");
  res.redirect("/admin/admin-products");
};

module.exports = {
  getAddProduct,
  postAddProduct,
  getAdminProducts,
  getEditProduct,
  postEditProduct,
  postDeleteProduct,
};
