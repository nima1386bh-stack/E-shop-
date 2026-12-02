const mongoose = require("mongoose");

const Schema = mongoose.Schema;

const userSchema = new Schema({
  userName: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    // برای String باید minlength/maxlength استفاده شود (min/max فقط برای عدد است)
    minlength: 4,
    maxlength: 16,
    lowercase: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
  },
  password: {
    type: String,
    required: true,
  },
  resetToken: String,
  expireTimeToken: Date,
  cart: {
    items: [
      {
        productId: {
          type: Schema.Types.ObjectId,
          ref: "E-shop",
          required: true,
        },
        quantity: {
          type: Number,
          required: true,
          min: 1,
        },
      },
    ],
  },
});

userSchema.methods.addToCart = function (product) {
  const index = this.cart.items.findIndex(
    (cp) => cp.productId.toString() === product._id.toString()
  );
  if (index >= 0) {
    this.cart.items[index].quantity += 1;
  } else {
    this.cart.items.push({ productId: product._id, quantity: 1 });
  }
  return this.save();
};

// تغییر تعداد (delta می‌تواند +1 یا -1 باشد؛ رسیدن به صفر یعنی حذف)
userSchema.methods.changeQuantity = function (productId, delta) {
  const index = this.cart.items.findIndex(
    (cp) => cp.productId.toString() === productId.toString()
  );
  if (index < 0) return Promise.resolve(this);
  const next = this.cart.items[index].quantity + delta;
  if (next <= 0) {
    this.cart.items.splice(index, 1);
  } else {
    this.cart.items[index].quantity = next;
  }
  return this.save();
};

// قبلاً save() برگردانده نمی‌شد و ریدایرکت قبل از ذخیره انجام می‌شد
userSchema.methods.removeCartItem = function (productId) {
  this.cart.items = this.cart.items.filter(
    (item) => item.productId.toString() !== productId.toString()
  );
  return this.save();
};

userSchema.methods.clearCart = function () {
  this.cart.items = [];
  return this.save();
};

module.exports = mongoose.model("User", userSchema);
