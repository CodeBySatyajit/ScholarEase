const express = require("express");
const ApiController = require("../controllers/api.js");
const ScholarshipApiController = require("../controllers/scholarshipApi.js");
const { requireAdmin, requireUser, requireWebOrigin } = require("../middleware/apiAuth.js");
const { createSearchRouter } = require("../dist/modules/search/routes/search.routes.js");

const router = express.Router();

router.use(createSearchRouter({ requireAdmin, requireWebOrigin }));

router.get("/api/v1/session", ApiController.getSession);
router.get("/api/v1/scholarships", ScholarshipApiController.listScholarships);

router.post("/api/v1/auth/signup", requireWebOrigin, ApiController.signup);
router.post("/api/v1/auth/login", requireWebOrigin, ApiController.login);
router.post("/api/v1/auth/logout", requireWebOrigin, ApiController.logout);

router.post("/api/v1/admin/login", requireWebOrigin, ApiController.adminLogin);
router.post("/api/v1/admin/logout", requireWebOrigin, requireAdmin, ApiController.adminLogout);
router.get("/api/v1/admin/scholarships", requireAdmin, ApiController.listAdminScholarships);
router.post("/api/v1/admin/scholarships", requireWebOrigin, requireAdmin, ApiController.createAdminScholarship);
router.get("/api/v1/admin/scholarships/:id", requireAdmin, ApiController.getAdminScholarship);
router.put("/api/v1/admin/scholarships/:id", requireWebOrigin, requireAdmin, ApiController.updateAdminScholarship);
router.delete("/api/v1/admin/scholarships/:id", requireWebOrigin, requireAdmin, ApiController.deleteAdminScholarship);

router.get("/api/v1/users/me", requireUser, ApiController.getStudentProfile);
router.put("/api/v1/users/me", requireWebOrigin, requireUser, ApiController.updateStudentProfile);
router.get("/api/v1/users/me/dashboard", requireUser, ApiController.getStudentDashboard);
router.get("/api/v1/users/me/saved-scholarships", requireUser, ApiController.getSavedScholarships);
router.put("/api/v1/users/me/saved-scholarships/:scholarshipId", requireWebOrigin, requireUser, ApiController.toggleSavedScholarship);
router.patch("/api/v1/users/me/applications", requireWebOrigin, requireUser, ApiController.updateApplicationCount);
router.get("/api/v1/scholarships/recommended", requireUser, ApiController.getRecommendedScholarships);
router.get("/api/v1/scholarships/:id", ScholarshipApiController.getScholarship);

router.get("/api/v1/reviews", ApiController.listReviews);
router.post("/api/v1/reviews", requireWebOrigin, requireUser, ApiController.createReview);
router.get("/api/v1/home", ApiController.getHomeHighlights);
router.get("/api/v1/news", ApiController.getEducationNews);

module.exports = router;
