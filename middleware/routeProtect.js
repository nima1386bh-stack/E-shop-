// فقط کاربران واردشده اجازه‌ی عبور دارند.
// (قبلاً session.isLoggedIn چک می‌شد ولی لاگین session.loggedIn را ست می‌کرد؛ پس همه‌ی کاربران ریدایرکت می‌شدند.)
const routeProtection = (req, res, next) => {
  if (!req.session.loggedIn || !req.user) {
    req.flash("error", "برای دسترسی به این صفحه ابتدا وارد حساب خود شوید.");
    return res.redirect("/getLogin");
  }
  next();
};

module.exports = routeProtection;
