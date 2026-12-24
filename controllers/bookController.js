import Book from "../models/Book.js";
import asyncHandler from "../utils/asyncHandler.js";
import AppError from "../utils/AppError.js";

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const pickBookFields = (body = {}) => {
    const allowed = ["title", "author", "price", "description", "category", "isbn", "stock", "cover"];
    const payload = {};
    for (const key of allowed) {
        if (body[key] !== undefined) {
            payload[key] = body[key];
        }
    }
    return payload;
};

export const getBooks = asyncHandler(async (req, res) => {
    const { search, category, minPrice, maxPrice, inStock, sort, page = 1, limit = 50 } = req.query;

    const filter = {};

    if (search && search.trim()) {
        const regex = new RegExp(escapeRegex(search.trim()), "i");
        filter.$or = [
            { title: regex },
            { author: regex },
            { description: regex },
            { category: regex }
        ];
    }

    if (category && category.trim()) {
        filter.category = new RegExp(`^${escapeRegex(category.trim())}$`, "i");
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
        filter.price = {};
        if (minPrice !== undefined && !Number.isNaN(Number(minPrice))) {
            filter.price.$gte = Number(minPrice);
        }
        if (maxPrice !== undefined && !Number.isNaN(Number(maxPrice))) {
            filter.price.$lte = Number(maxPrice);
        }
        if (Object.keys(filter.price).length === 0) {
            delete filter.price;
        }
    }

    if (inStock === "true") {
        filter.stock = { $gt: 0 };
    }

    const sortMap = {
        price_asc: { price: 1 },
        price_desc: { price: -1 },
        title: { title: 1 },
        oldest: { createdAt: 1 },
        newest: { createdAt: -1 }
    };
    const sortOption = sortMap[sort] || { createdAt: -1 };

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [books, total] = await Promise.all([
        Book.find(filter).sort(sortOption).skip(skip).limit(limitNum),
        Book.countDocuments(filter)
    ]);

    res.status(200).json({
        success: true,
        count: books.length,
        total,
        page: pageNum,
        pages: Math.ceil(total / limitNum) || 1,
        data: books
    });
});

export const getBookById = asyncHandler(async (req, res) => {
    const book = await Book.findById(req.params.id);

    if (!book) {
        throw new AppError("Book not found", 404);
    }

    res.status(200).json({
        success: true,
        data: book
    });
});

export const createBook = asyncHandler(async (req, res) => {
    const payload = pickBookFields(req.body);
    const book = await Book.create(payload);

    res.status(201).json({
        success: true,
        message: "Book created successfully",
        data: book
    });
});

export const updateBook = asyncHandler(async (req, res) => {
    const payload = pickBookFields(req.body);

    if (Object.keys(payload).length === 0) {
        throw new AppError("No valid fields provided for update", 400);
    }

    const book = await Book.findByIdAndUpdate(req.params.id, payload, {
        new: true,
        runValidators: true
    });

    if (!book) {
        throw new AppError("Book not found", 404);
    }

    res.status(200).json({
        success: true,
        message: "Book updated successfully",
        data: book
    });
});

export const deleteBook = asyncHandler(async (req, res) => {
    const book = await Book.findByIdAndDelete(req.params.id);

    if (!book) {
        throw new AppError("Book not found", 404);
    }

    res.status(200).json({
        success: true,
        message: "Book deleted successfully"
    });
});
