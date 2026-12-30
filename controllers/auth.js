const UserInfo = require("../models/UserInfo.js");
const getWebOrigin = require("../config/webOrigin.js");

function webPath(path) {
  const origin = getWebOrigin();
  return origin ? `${origin}${path}` : path;
}

module.exports.googleCallback = async (req, res) => {
  const user = req.user;
  if (!user) {
    return res.redirect(webPath("/login"));
  }

  try {
    await UserInfo.findOneAndUpdate(
      { userID: user._id },
      { $setOnInsert: { userID: user._id } },
      { upsert: true, new: true },
    );

    req.session.user = {
      id: user._id,
      FirstName: user.FirstName,
      LastName: user.LastName,
      Email: user.Email,
      Mobile: user.Mobile || null,
      profilePicture: user.profilePicture || null,
    };

    req.session.save((error) => {
      if (error) {
        console.error("Could not save the Google sign-in session.", error);
        return res.redirect(webPath("/login"));
      }
      res.redirect(webPath("/dashboard"));
    });
  } catch (error) {
    console.error("Google OAuth callback failed.", error);
    res.redirect(webPath("/login"));
  }
};
