const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const DEFAULT_PAGE_SIZE = 20;
const mongoose = require("mongoose");

function badRequest(message) {
    return Object.assign(new Error(message), { status: 400 });
}

function parsePositiveInteger(value, name, defaultValue) {
    if (value === undefined) {
        return defaultValue;
    }
    if (typeof value !== "string" || !/^\d+$/.test(value)) {
        throw badRequest(`${name} must be a positive integer.`);
    }

    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
        throw badRequest(`${name} must be a positive integer.`);
    }
    return parsed;
}

function parsePagination(query, {
    allowedSortFields,
    defaultSortBy,
    defaultSortOrder = "desc",
    secondarySort = {},
}) {
    const page = parsePositiveInteger(query.page, "page", 1);
    const pageSize = parsePositiveInteger(query.limit, "limit", DEFAULT_PAGE_SIZE);
    if (!PAGE_SIZE_OPTIONS.includes(pageSize)) {
        throw badRequest(`limit must be one of ${PAGE_SIZE_OPTIONS.join(", ")}.`);
    }

    const sortBy = query.sortBy === undefined ? defaultSortBy : query.sortBy;
    if (typeof sortBy !== "string" || !allowedSortFields.includes(sortBy)) {
        throw badRequest("sortBy is not supported.");
    }

    const sortOrder = query.sortOrder === undefined
        ? defaultSortOrder
        : query.sortOrder;
    if (sortOrder !== "asc" && sortOrder !== "desc") {
        throw badRequest("sortOrder must be 'asc' or 'desc'.");
    }

    const direction = sortOrder === "asc" ? 1 : -1;
    const sort = { [sortBy]: direction };
    for (const [field, fieldDirection] of Object.entries(secondarySort)) {
        if (field !== sortBy && field !== "_id") {
            sort[field] = fieldDirection;
        }
    }
    if (sortBy !== "_id") {
        sort._id = direction;
    }

    const skip = (page - 1) * pageSize;
    if (!Number.isSafeInteger(skip)) {
        throw badRequest("The requested page is too large.");
    }

    return { page, pageSize, skip, sort };
}

function createPaginationMetadata(page, pageSize, totalRecords) {
    const totalPages = Math.ceil(totalRecords / pageSize);
    const currentPage = totalPages === 0 ? 1 : Math.min(page, totalPages);
    return {
        currentPage,
        pageSize,
        totalRecords,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1,
    };
}

function parseCursorPagination(query) {
    const options = parsePagination(query, {
        allowedSortFields: ["_id"],
        defaultSortBy: "_id",
        defaultSortOrder: "desc",
    });
    const direction = query.direction === undefined ? "next" : query.direction;
    if (direction !== "next" && direction !== "previous") {
        throw badRequest("direction must be 'next' or 'previous'.");
    }

    const cursor = query.cursor;
    if (cursor !== undefined && (
        typeof cursor !== "string" ||
        !/^[a-f\d]{24}$/i.test(cursor) ||
        !mongoose.Types.ObjectId.isValid(cursor)
    )) {
        throw badRequest("cursor must be a valid record ID.");
    }
    if (!cursor && direction === "previous") {
        throw badRequest("A cursor is required when moving to a previous page.");
    }
    if (!cursor && options.page > 1) {
        throw badRequest("A cursor is required for pages after the first.");
    }

    return { ...options, cursor, direction };
}

async function paginateQuery({ model, filter, projection, options }) {
    const { page, pageSize, sort } = options;
    const countQuery = model.countDocuments(filter);
    if (Object.keys(filter).length === 0) {
        countQuery.hint("_id_");
    }

    const findPage = (currentPage) => model
        .find(filter, projection)
        .sort(sort)
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize)
        .lean()
        .exec();

    const [totalRecords, initialData] = await Promise.all([
        countQuery.exec(),
        findPage(page),
    ]);
    const pagination = createPaginationMetadata(page, pageSize, totalRecords);
    const data = page === pagination.currentPage || totalRecords === 0
        ? initialData
        : await findPage(pagination.currentPage);

    return { data, pagination };
}

async function paginateCursorQuery({ model, filter, projection, options }) {
    const { page, pageSize, cursor, direction } = options;
    const countQuery = model.countDocuments(filter);
    if (Object.keys(filter).length === 0) {
        countQuery.hint("_id_");
    }
    const cursorCondition = cursor
        ? {
            _id: {
                [direction === "next" ? "$lt" : "$gt"]:
                    new mongoose.Types.ObjectId(cursor),
            },
        }
        : {};
    const queryFilter = Object.keys(cursorCondition).length
        ? Object.keys(filter).length
            ? { $and: [filter, cursorCondition] }
            : cursorCondition
        : filter;
    const sort = { _id: direction === "previous" ? 1 : -1 };

    const [totalRecords, rows] = await Promise.all([
        countQuery.exec(),
        model.find(queryFilter, projection)
            .sort(sort)
            .limit(pageSize + 1)
            .lean()
            .exec(),
    ]);

    const data = rows.slice(0, pageSize);
    if (direction === "previous") {
        data.reverse();
    }
    const pagination = createPaginationMetadata(page, pageSize, totalRecords);
    pagination.hasNextPage = pagination.currentPage < pagination.totalPages;
    pagination.hasPreviousPage = pagination.currentPage > 1;
    pagination.nextCursor = pagination.hasNextPage
        ? data.at(-1)?._id.toString()
        : undefined;
    pagination.previousCursor = pagination.hasPreviousPage
        ? data[0]?._id.toString()
        : undefined;

    return { data, pagination };
}

module.exports = {
    DEFAULT_PAGE_SIZE,
    PAGE_SIZE_OPTIONS,
    createPaginationMetadata,
    paginateCursorQuery,
    paginateQuery,
    parseCursorPagination,
    parsePagination,
};
