if(process.env.NODE_ENV !== "production"){
  require("dotenv").config();
}

const express = require("express");
const mongoose = require("mongoose");
const ejs = require("ejs");
const path = require("path");
const ejsMate = require("ejs-mate");
const flash = require("connect-flash");
const session = require("express-session");
const methodOverride = require("method-override");
const passport = require("passport");
const ExpressError = require("./utils/ExpressError.js");
const User = require("./models/User.js");
const userRouter = require("./routes/user.js");
const authRouter = require("./routes/auth.js");
const MongoStore = require("connect-mongo").default;
const scholarshipRouter = require("./routes/scholarship.js");
const adminRouter = require("./routes/admin.js");
const reviewRouter = require("./routes/reviews.js");
const apiRouter = require("./routes/api.js");
const scholarship = require("./models/scholarship.js");

// Initialize Passport configuration
require("./config/passport.js");

const app = express();


app.engine("ejs", ejsMate);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.set("public", path.join(__dirname, "public"));

const port = Number(process.env.PORT || 3000);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride("_method"));
app.use(express.static("public"));
app.use(express.static(path.join(__dirname, "public")));
app.use(express.static(path.join(__dirname, "views")));

const dbUrl = process.env.MONGO_URL;
const sessionSecret = process.env.SECRET;

if (!dbUrl) {
  throw new Error("MONGO_URL must be configured before starting ScholarEase.");
}
if (!sessionSecret) {
  throw new Error("SECRET must be configured before starting ScholarEase.");
}

function configureApplication(store) {
  const sessionConfig = {
    store,
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    name: "sid",
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  };

  app.use(session(sessionConfig));
  app.use(flash());
  app.use(passport.initialize());
  app.use(passport.session());

  app.use((req, res, next) => {
    res.locals.success = req.flash("success");
    res.locals.error = req.flash("error");
    res.locals.currentUser = req.session.user || null;
    res.locals.currentAdmin = req.session.admin || null;
    next();
  });

  app.use("/", userRouter);
  app.use("/", authRouter);
  app.use("/", apiRouter);
  app.use("/", scholarshipRouter);
  app.use("/", adminRouter);
  app.use("/", reviewRouter);

  app.get("/contact", (req, res) => {
    res.render("general/contact.ejs");
  });

  app.get("/faq", (req, res) => {
    res.render("general/faq.ejs");
  });

  app.get("/about", (req, res) => {
    res.render("general/about.ejs");
  });

  app.use((req, res, next) => {
    next(new ExpressError("Page Not Found", 404));
  });

  app.use((err, req, res, next) => {
    const { statuscode = 500, message = "Something went wrong" } = err;
    res.render("error.ejs", { statuscode, message });
  });
}

async function main() {
  await mongoose.connect(dbUrl, {
    serverSelectionTimeoutMS: 5000,
    autoIndex: false,
  });

  const store = MongoStore.create({
    client: mongoose.connection.getClient(),
    touchAfter: 24 * 60 * 60,
    crypto: {
      secret: sessionSecret,
    },
  });
  store.on("error", (error) => {
    console.error("SESSION STORE ERROR", error);
  });

  configureApplication(store);
  console.log("Connected to MongoDB");
  app.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
  });
}

main().catch(async (error) => {
  console.error("Unable to start ScholarEase because MongoDB is unavailable.", error);
  try {
    await mongoose.disconnect();
  } catch (disconnectError) {
    console.error("Unable to close MongoDB after startup failure.", disconnectError);
  }
  process.exitCode = 1;
});
