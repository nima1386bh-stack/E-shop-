(function () {
  // منوی موبایل
  var toggle = document.getElementById("navToggle");
  var links = document.getElementById("navLinks");
  if (toggle && links) {
    toggle.addEventListener("click", function () {
      links.classList.toggle("open");
    });
  }

  // بستن خودکار پیام‌ها (toast)
  function hideToast(t) {
    t.classList.add("hide");
    setTimeout(function () { t.remove(); }, 400);
  }
  document.querySelectorAll(".toast").forEach(function (t, i) {
    var x = t.querySelector(".x");
    if (x) x.addEventListener("click", function () { hideToast(t); });
    setTimeout(function () { hideToast(t); }, 4500 + i * 500);
  });

  // تأیید حذف
  document.querySelectorAll("form[data-confirm]").forEach(function (f) {
    f.addEventListener("submit", function (e) {
      if (!window.confirm(f.getAttribute("data-confirm"))) e.preventDefault();
    });
  });

  // عکس جایگزین برای لینک‌های خراب
  var placeholder =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">' +
        '<rect width="400" height="300" fill="#eceaff"/>' +
        '<g fill="none" stroke="#7a6bff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" transform="translate(160 100)">' +
        '<rect x="0" y="0" width="80" height="80" rx="16"/><circle cx="26" cy="28" r="8"/><path d="m80 60-22-22-48 42"/></g></svg>'
    );
  document.querySelectorAll("img").forEach(function (img) {
    img.addEventListener("error", function () {
      if (img.src !== placeholder) img.src = placeholder;
    });
    // اگر خطا قبل از اجرای این اسکریپت رخ داده باشد
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) img.src = placeholder;
  });

  // پیش‌نمایش زنده‌ی عکس در فرم محصول
  var urlInput = document.getElementById("product_image_url");
  var box = document.getElementById("previewBox");
  if (urlInput && box) {
    urlInput.addEventListener("input", function () {
      var v = urlInput.value.trim();
      if (!v) return;
      box.innerHTML = "";
      var im = document.createElement("img");
      im.alt = "";
      im.src = v;
      im.addEventListener("error", function () { im.src = placeholder; });
      box.appendChild(im);
    });
  }
})();
