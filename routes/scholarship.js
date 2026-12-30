const express = require("express");
const scholarships = require("../models/scholarship.js");
const ExpressError = require("../utils/ExpressError.js");
const WrapAsync = require("../utils/WrapAsync.js");
const ScholarshipController = require("../controllers/scholarship.js");

const router = express.Router();

router.route("/api/v1/scholarships")
    .get(ScholarshipController.listScholarships);

// AI Recommendation route - requires login (MUST come BEFORE /scholarships)
router.route("/scholarships/recommended")
    .get(WrapAsync(ScholarshipController.renderRecommendedScholarships));

// Only show scholarships - public route
router.route("/scholarships") 
    .get(ScholarshipController.renderScholarshipForm);

router.route("/")
    .get(WrapAsync(ScholarshipController.homePage));

module.exports = router;