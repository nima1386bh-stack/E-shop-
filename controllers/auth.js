const crypto = require("crypto");
const bcrypt = require("bcrypt");
const User = require("../models/user");
const sendMail = require("../utils/sendEmail");

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

const getLogin = (req, res) => {
  res.render("shop/login", { pageTitle: "ورود", path: "/login" });
};

const postLogin = async (req, res) => {
  const email = (req.body.email || "").trim().toLowerCase();
  const password = req.body.password || "";

  const user = await User.findOne({ email });
  if (!user) {
    req.flash("error", "کاربری با این ایمیل پیدا نشد. لطفاً ثبت‌نام کنید.");
    return res.redirect("/getSignUp");
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    // قبلاً در این حالت هیچ پاسخی ارسال نمی‌شد و صفحه تا ابد لود می‌ماند
    req.flash("error", "ایمیل یا رمز عبور اشتباه است.");
    return res.redirect("/getLogin");
  }

  // فقط شناسه‌ی کاربر در سشن ذخیره می‌شود (نه کل سند همراه هش رمز)
  req.session.loggedIn = true;
  req.session.userId = user._id.toString();
  req.flash("success", "با موفقیت وارد شدید");
  req.session.save((err) => {
    if (err) console.error("session save error:", err);
    res.redirect("/shop");
  });
};

const postLogout = (req, res, next) => {
  // flash داخل سشن ذخیره می‌شود؛ پس به‌جای destroy از regenerate استفاده می‌کنیم
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.flash("success", "با موفقیت خارج شدید");
    req.session.save(() => res.redirect("/shop"));
  });
};

const getSignUp = (req, res) => {
  res.render("shop/signUp", { pageTitle: "ثبت‌نام", path: "/signUp" });
};

const postSignUp = async (req, res) => {
  const userName = (req.body.user_name || "").trim().toLowerCase();
  const email = (req.body.email || "").trim().toLowerCase();
  const password = req.body.password || "";
  const rePassword = req.body.re_password || "";

  const fail = (msg) => {
    req.flash("error", msg);
    return res.redirect("/getSignUp");
  };

  if (userName.length < 4 || userName.length > 16)
    return fail("نام کاربری باید بین ۴ تا ۱۶ کاراکتر باشد.");
  if (!email) return fail("ایمیل را وارد کنید.");
  if (password.length < 6) return fail("رمز عبور باید حداقل ۶ کاراکتر باشد.");
  // قبلاً تکرار رمز اصلاً بررسی نمی‌شد
  if (password !== rePassword) return fail("رمز عبور و تکرار آن یکسان نیستند.");

  // قبلاً بعد از ریدایرکت، کد ادامه پیدا می‌کرد و کاربر تکراری هم ساخته می‌شد (خطای headers already sent)
  const existing = await User.findOne({ $or: [{ email }, { userName }] });
  if (existing) return fail("این ایمیل یا نام کاربری قبلاً ثبت شده است.");

  const hashed = await bcrypt.hash(password, 10);
  await new User({ userName, email, password: hashed }).save();

  req.flash("success", "ثبت‌نام با موفقیت انجام شد. لطفاً وارد شوید.");
  res.redirect("/getLogin");

  sendMail({
    email,
    subject: "ثبت‌نام شما با موفقیت انجام شد",
    text: "از انتخاب شما به فروشگاه ما خوش آمدید.",
    html: "<p>از انتخاب شما به فروشگاه ما خوش آمدید.</p>",
  });
};

const getReset = (req, res) => {
  res.render("shop/reset", { pageTitle: "بازیابی رمز عبور", path: "/reset" });
};

const postReset = async (req, res) => {
  const email = (req.body.email || "").trim().toLowerCase();
  const user = await User.findOne({ email });

  if (!user) {
    req.flash("error", "کاربری با این ایمیل وجود ندارد.");
    return res.redirect("/getReset");
  }

  const token = crypto.randomBytes(32).toString("hex");
  user.resetToken = token;
  user.expireTimeToken = Date.now() + 60 * 60 * 1000;
  await user.save();

  req.flash("success", "لینک بازیابی رمز عبور به ایمیل شما ارسال شد.");
  res.redirect("/getLogin");

  sendMail({
    email,
    subject: "بازیابی رمز عبور",
    text: `برای تعیین رمز جدید این لینک را باز کنید: ${BASE_URL}/getResetPassword/${token}`,
    html: `<p>برای تعیین رمز عبور جدید روی لینک زیر کلیک کنید (تا یک ساعت معتبر است):</p>
           <p><a href="${BASE_URL}/getResetPassword/${token}">تعیین رمز جدید</a></p>`,
  });
};

const getResetPassword = async (req, res) => {
  const token = req.params.token;
  const user = await User.findOne({
    resetToken: token,
    expireTimeToken: { $gt: Date.now() },
  });

  // قبلاً اگر توکن نامعتبر بود user._id باعث کرش می‌شد
  if (!user) {
    req.flash("error", "لینک بازیابی نامعتبر است یا منقضی شده.");
    return res.redirect("/getReset");
  }

  res.render("shop/new-password", {
    pageTitle: "رمز عبور جدید",
    path: "/resetPassword",
    userId: user._id.toString(),
    returnedToken: token,
  });
};

const postNewPassword = async (req, res) => {
  // نام فیلدها در فرم و کنترلر قبلاً یکی نبود (returned_tokrn / user_id) و رمز هرگز ذخیره نمی‌شد
  const { password, userId, returnedToken } = req.body;

  if (!password || password.length < 6) {
    req.flash("error", "رمز عبور باید حداقل ۶ کاراکتر باشد.");
    return res.redirect(`/getResetPassword/${encodeURIComponent(returnedToken || "")}`);
  }

  const user = await User.findOne({
    _id: userId,
    resetToken: returnedToken,
    expireTimeToken: { $gt: Date.now() },
  });
  if (!user) {
    req.flash("error", "لینک بازیابی نامعتبر است یا منقضی شده.");
    return res.redirect("/getReset");
  }

  user.password = await bcrypt.hash(password, 12);
  user.resetToken = undefined;
  user.expireTimeToken = undefined;
  await user.save();

  req.flash("success", "رمز عبور با موفقیت تغییر کرد. وارد شوید.");
  res.redirect("/getLogin");
};

module.exports = {
  getLogin,
  postLogin,
  postLogout,
  getSignUp,
  postSignUp,
  getReset,
  postReset,
  getResetPassword,
  postNewPassword,
};
