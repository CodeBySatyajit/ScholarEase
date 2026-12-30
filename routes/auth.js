const express = require("express");
const passport = require("passport");
const AuthController = require("../controllers/auth.js");
const getWebOrigin = require("../config/webOrigin.js");

const router = express.Router();

function webUrl(path) {
  const origin = getWebOrigin();
  return origin ? `${origin}${path}` : path;
}

router.get(
  "/auth/google",
  (req, res, next) => {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      console.error("Google OAuth credentials are not configured.");
      return res.redirect(webUrl("/login"));
    }
    next();
  },
  passport.authenticate("google", { scope: ["profile", "email"] }),
);

router.get(
  "/auth/google/callback",
  passport.authenticate("google", {
    failureRedirect: webUrl("/login"),
    session: true,
  }),
  AuthController.googleCallback,
);

module.exports = router;
