const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const scholarshipSchema = new Schema({
    title: {
        type: String,
        required: true
    },

    type: {
        type: String,
        required: true,
        enum: ['government', 'private', 'other']
    },

    Amount: {
        type: Number,
        required: true
    },

    About: {
        type: String,
        required: true
    },

    Eligibility: {
        type: String,
        required: true
    },

    Deadline: {
        type: Date,
        required: true
    },

    Benefits: {
        type: String,
        required: true
    },

    Region: {
        type: String,
        required: true
    },

    Documents: {
        type: String,
        required: true
    },

    ApplyLink: {
        type: String,
        required: true
    },

    Gender : {
        type : String,
        required : false,
        enum : [ 'female', 'both']
    },

    Category : {
        type : String,
        required : false,
        enum : [
            'General', 'Open', 'EWS', 'OBC', 'OBC-NCL', 'OBC-CL', 'SEBC',
            'SC', 'ST', 'VJNT', 'NT-A', 'NT-B', 'NT-C', 'NT-D', 'SBC',
            'Minority', 'Other', 'All'
        ]
    },

    CourseCategory : {
        type : String,
        required : false,
        enum : ['engineering', 'medical', 'management', 'arts', 'science','commerce', 'other', 'all']
    },

    State : {
        type : String,
        required : false,
        enum : ['andhra pradesh', 'arunachal pradesh', 'assam', 'bihar', 'chhattisgarh', 'goa', 'gujarat', 'haryana', 'himachal pradesh', 'jammu and kashmir', 'jharkhand', 'karnataka', 'kerala', 'madhaya pradesh', 'maharashtra', 'manipur', 'meghalaya', 'mizoram', 'nagaland', 'odisha', 'punjab', 'rajasthan', 'sikkim', 'tamil nadu', 'telangana', 'tripura', 'uttar pradesh', 'uttarakhand', 'west bengal', 'all','punjab']
    },

    Education : {
        type : String,
        required : false,
        enum : ['all','class 1', 'class 2', 'class 3', 'class 4', 'class 5', 'class 6', 'class 7', 'class 8', 'class 9', 'class 10', 'class 11', 'class 12', 'diploma', 'graduation', 'post graduation']
    },

    Note: {
        type: String,
        required: false
    },

    searchNormalizedText: {
        type: String,
        required: false,
        select: false
    },

    searchEmbedding: {
        type: [Number],
        required: false,
        select: false
    },

    searchEmbeddingMeta: {
        type: new Schema({
            contentHash: { type: String, required: false },
            version: { type: Number, required: false },
            provider: { type: String, required: false },
            model: { type: String, required: false },
            dimensions: { type: Number, required: false },
            status: {
                type: String,
                enum: ['pending', 'processing', 'ready', 'failed'],
                required: false
            },
            attempts: { type: Number, default: 0 },
            lastError: { type: String, required: false },
            embeddedAt: { type: Date, required: false }
        }, { _id: false }),
        required: false,
        select: false
    }

}, { timestamps: true });

scholarshipSchema.index(
    { updatedAt: -1, _id: -1 },
    { name: "scholarships_updatedAt_id" },
);
scholarshipSchema.index(
    { Deadline: 1, _id: 1 },
    { name: "scholarships_deadline_id" },
);
scholarshipSchema.index(
    { Deadline: 1, updatedAt: -1, _id: 1 },
    { name: "scholarships_deadline_updatedAt_id" },
);
scholarshipSchema.index(
    { Amount: 1, _id: 1 },
    { name: "scholarships_amount_id" },
);
scholarshipSchema.index(
    { title: 1, _id: 1 },
    { name: "scholarships_title_id" },
);

for (const field of [
    "Education",
    "Gender",
    "State",
    "Category",
    "CourseCategory",
    "type",
]) {
    scholarshipSchema.index(
        { [field]: 1, updatedAt: -1, _id: -1 },
        { name: `scholarships_${field}_updatedAt_id` },
    );
}

scholarshipSchema.index(
    {
        title: "text",
        Eligibility: "text",
        About: "text",
        Benefits: "text",
        Documents: "text",
        Region: "text",
        CourseCategory: "text",
        type: "text",
        Gender: "text",
        Note: "text",
    },
    { name: "scholarships_text_search", default_language: "none" },
);
scholarshipSchema.index(
    { "searchEmbeddingMeta.status": 1, "searchEmbeddingMeta.version": 1, updatedAt: -1 },
    { name: "scholarships_embedding_sync" },
);

module.exports = mongoose.models.Scholarship || mongoose.model('Scholarship', scholarshipSchema);
