const Scholarship = require("../models/scholarship.js");

const searchableFields = [
    "title",
    "Eligibility",
    "About",
    "Benefits",
    "Documents",
    "Region",
    "CourseCategory",
    "type",
    "Gender",
    "Note",
];

const filterKeys = [
    "keyword",
    "classLevel",
    "gender",
    "state",
    "category",
    "courseCategory",
    "type",
];

function filterValue(filters, key) {
    const value = filters[key];
    return typeof value === "string" ? value.trim() : "";
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildScholarshipQuery(filters) {
    const query = {};
    const exactFilters = [
        ["classLevel", "Education"],
        ["gender", "Gender"],
        ["state", "State"],
        ["category", "Category"],
        ["courseCategory", "CourseCategory"],
        ["type", "type"],
    ];

    for (const [filterKey, field] of exactFilters) {
        const value = filterValue(filters, filterKey);
        if (value) {
            query[field] = { $regex: new RegExp(`^${escapeRegex(value)}$`, "i") };
        }
    }

    const keyword = filterValue(filters, "keyword");
    if (keyword) {
        query.$or = keyword.split(/\s+/).filter(Boolean).flatMap((word) => {
            const escapedWord = escapeRegex(word);
            return searchableFields.map((field) => ({
                [field]: { $regex: escapedWord, $options: "i" },
            }));
        });
    }

    return query;
}

module.exports.listScholarships = async (req, res) => {
    const hasInvalidFilter = filterKeys.some((key) => {
        const value = req.query[key];
        return value !== undefined && (typeof value !== "string" || value.length > 200);
    });

    if (hasInvalidFilter) {
        return res.status(400).json({
            error: "Scholarship filters must be single values of 200 characters or fewer.",
        });
    }

    try {
        const scholarships = await Scholarship.find(buildScholarshipQuery(req.query))
            .sort({ updatedAt: -1 })
            .select(
                "title type Amount About Eligibility Deadline Benefits Region Documents ApplyLink Gender Category CourseCategory State Education Note",
            )
            .lean();

        res.json({ scholarships });
    } catch (error) {
        console.error("Failed to retrieve scholarships from the public API", error);
        res.status(500).json({ error: "Unable to retrieve scholarships right now." });
    }
};
