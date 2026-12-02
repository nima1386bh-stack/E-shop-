const nodemailer = require("nodemailer");

// اطلاعات SMTP از متغیرهای محیطی خوانده می‌شود (قبلاً یوزر/پسورد داخل کد بود).
// اگر تنظیم نشده باشد، ایمیل در کنسول چاپ می‌شود تا برنامه کار کند و خراب نشود.
let transport = null;
if (process.env.SMTP_USER && process.env.SMTP_PASS) {
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.ethereal.email",
    port: Number(process.env.SMTP_PORT) || 587,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

const sendMail = async ({ email, subject, html, text }) => {
  const message = {
    from: process.env.MAIL_FROM || "E-Shop <no-reply@eshop.local>",
    to: email,
    subject,
    html,
    text,
  };

  if (!transport) {
    console.log("[mail:dev] SMTP تنظیم نشده؛ ایمیل ارسال نشد. محتوا:\n", message);
    return;
  }

  try {
    const info = await transport.sendMail(message);
    console.log("mail sent:", info.messageId);
  } catch (err) {
    // خطای ایمیل نباید باعث کرش یا خطای ثبت‌نام شود
    console.error("mail error:", err.message);
  }
};

module.exports = sendMail;
