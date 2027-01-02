const scholarshipCardProjection = "title type Amount Deadline Eligibility";
const savedScholarshipProjection =
    "title type Amount Deadline Region ApplyLink Eligibility About";
const adminScholarshipProjection =
    "title type Amount Deadline Region About";
const scholarshipDetailsProjection =
    "title type Amount About Eligibility Deadline Benefits Region Documents ApplyLink Gender Category CourseCategory State Education Note";

module.exports = {
    adminScholarshipProjection,
    savedScholarshipProjection,
    scholarshipCardProjection,
    scholarshipDetailsProjection,
};
