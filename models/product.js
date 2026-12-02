const mongoose = require("mongoose");

const Schema = mongoose.Schema;

const productSchema = new Schema({
  name: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  imageUrl: { type: String, required: true, trim: true },
  prDate: { type: Date, default: Date.now },
  description: { type: String, required: true, trim: true },
  // صاحب محصول (در کنترلر ادمین ست می‌شود)
  userId: { type: Schema.Types.ObjectId, ref: "User" },
});

module.exports = mongoose.model("E-shop", productSchema);
