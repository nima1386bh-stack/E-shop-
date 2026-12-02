const express = require("express");
const adminController = require("../controllers/admin");
const isAuthenticated = require("../middleware/routeProtect");

const router = express.Router();

// همه‌ی مسیرهای ادمین (از جمله POSTها که قبلاً محافظت نشده بودند) نیاز به ورود دارند
router.use(isAuthenticated);

router.get("/add-product", adminController.getAddProduct);
router.post("/add-product", adminController.postAddProduct);
router.get("/admin-products", adminController.getAdminProducts);
router.get("/admin-edit-product/:productId", adminController.getEditProduct);
router.post("/admin-edit-product", adminController.postEditProduct);
router.post("/admin-delete-product", adminController.postDeleteProduct);

module.exports = router;
