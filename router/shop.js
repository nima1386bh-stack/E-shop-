const express = require("express");
const shopController = require("../controllers/shop");
const isAuthenticated = require("../middleware/routeProtect");

const router = express.Router();

router.get("/shop", shopController.getAllProducts);
router.get("/shop/product-list", shopController.getProductList);
router.get("/shop/product-details/:productId", shopController.getProductDetails);

// سبد خرید و سفارش‌ها قبلاً محافظت نشده بودند و req.user نداشتند
router.get("/shop/cart", isAuthenticated, shopController.getCart);
router.post("/shop/cart", isAuthenticated, shopController.postCart);
router.post("/shop/cart/change_quantity", isAuthenticated, shopController.postChangeQuantity);
router.post("/shop/cart/delete_cart_item", isAuthenticated, shopController.postDeleteCartItem);
router.post("/shop/postOrder", isAuthenticated, shopController.postOrder);
router.get("/shop/getOrder", isAuthenticated, shopController.getOrders);

module.exports = router;
