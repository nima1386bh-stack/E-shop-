const express = require("express");
const authController = require("../controllers/auth");

const authRouter = express.Router();

authRouter.get("/getLogin", authController.getLogin);
authRouter.post("/postLogin", authController.postLogin);
authRouter.post("/postLogout", authController.postLogout);
authRouter.get("/getSignUp", authController.getSignUp);
authRouter.post("/postSignUp", authController.postSignUp);
authRouter.get("/getReset", authController.getReset);
authRouter.post("/postReset", authController.postReset);
authRouter.get("/getResetPassword/:token", authController.getResetPassword);
authRouter.post("/postNewPassword", authController.postNewPassword);

module.exports = authRouter;
