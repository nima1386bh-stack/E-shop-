const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const MongoDbStore = require("connect-mongodb-session")(session);
const flash = require("connect-flash");
const csrf = require("csurf");

const User = require("./models/user");
const adminRouter = require("./router/admin");
const shopRouter = require("./router/shop");
const authRouter = require("./router/auth");

const PORT = process.env.PORT || 3000;
// نکته: از 127.0.0.1 به‌جای localhost استفاده شده؛ در Node 17+ کلمه‌ی localhost
// گاهی به ::1 (IPv6) تبدیل می‌شود و اتصال به MongoDB با ECONNREFUSED شکست می‌خورد.
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/E-shop";
const SESSION_SECRET = process.env.SESSION_SECRET || "dev-only-secret-change-me";

const app = express();

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "ejs");

app.use(express.static(path.join(__dirname, "public")));
// درخواست favicon نباید سشن/فلش را مصرف کند
app.get("/favicon.ico", (req, res) => res.status(204).end());

app.use(express.urlencoded({ extended: false }));

// ذخیره‌ی سشن (در تست می‌توان استور دیگری تزریق کرد)
function buildApp(store) {
  // مقادیر پیش‌فرض قالب‌ها؛ تا حتی اگر خطا قبل از سشن/CSRF رخ داد صفحه‌ی خطا درست رندر شود
  app.use((req, res, next) => {
    res.locals.isAuthenticated = false;
    res.locals.csrfToken = "";
    res.locals.currentUser = null;
    res.locals.cartCount = 0;
    res.locals.success = [];
    res.locals.error = [];
    res.locals.path = "";
    res.locals.formatPrice = (n) => Number(n || 0).toLocaleString("fa-IR");
    next();
  });

  app.use(
    session({
      secret: SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      store,
      cookie: { httpOnly: true, sameSite: "lax", maxAge: 1000 * 60 * 60 * 24 * 7 },
    })
  );

  app.use(flash());
  app.use(csrf());

  // بارگذاری کاربر واقعی از روی سشن (قبلاً req.user هرگز مقدار نمی‌گرفت)
  app.use(async (req, res, next) => {
    if (!req.session.userId) return next();
    const user = await User.findById(req.session.userId);
    if (user) {
      req.user = user;
    } else {
      // کاربر دیگر وجود ندارد
      req.session.loggedIn = false;
      delete req.session.userId;
    }
    next();
  });

  app.use((req, res, next) => {
    res.locals.isAuthenticated = !!(req.session.loggedIn && req.user);
    res.locals.csrfToken = req.csrfToken();
    res.locals.currentUser = req.user || null;
    res.locals.cartCount = req.user
      ? req.user.cart.items.reduce((s, i) => s + i.quantity, 0)
      : 0;
    res.locals.success = req.flash("success");
    res.locals.error = req.flash("error");
    next();
  });

  app.get("/", (req, res) => res.redirect("/shop"));
  app.use(shopRouter);
  app.use("/admin", adminRouter);
  app.use(authRouter);

  // 404
  app.use((req, res) => {
    res.status(404).render("error", {
      pageTitle: "صفحه پیدا نشد",
      code: 404,
      message: "صفحه‌ای که دنبالش بودید وجود ندارد.",
    });
  });

  // خطاهای عمومی و خطای CSRF
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.code === "EBADCSRFTOKEN") {
      return res.status(403).render("error", {
        pageTitle: "درخواست نامعتبر",
        code: 403,
        message: "نشست شما منقضی شده یا درخواست معتبر نیست. صفحه را رفرش کنید و دوباره تلاش کنید.",
      });
    }
    console.error(err);
    if (res.headersSent) return next(err);
    res.status(500).render("error", {
      pageTitle: "خطای سرور",
      code: 500,
      message: "مشکلی در سرور رخ داد. لطفاً دوباره تلاش کنید.",
    });
  });

  return app;
}

module.exports = { app, buildApp };

if (require.main === module) {
  const store = new MongoDbStore({ uri: MONGO_URI, collection: "mySession" });
  store.on("error", (err) => console.error("Session store error:", err.message));
  buildApp(store);

  mongoose
    .connect(MONGO_URI)
    .then(() => {
      app.listen(PORT, () => {
        console.log("server is running...");
        console.log(`http://localhost:${PORT}/shop`);
      });
    })
    .catch((err) => {
      console.error("MongoDB connection failed:", err.message);
      process.exit(1);
    });
}
