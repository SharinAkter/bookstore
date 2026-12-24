import Cart from "../models/Cart.js";
import Book from "../models/Book.js";
import asyncHandler from "../utils/asyncHandler.js";
import AppError from "../utils/AppError.js";

const buildCartPayload = async (userId) => {
    const cart = await Cart.findOne({ user: userId }).populate(
        "items.book",
        "title author price stock cover"
    );

    if (!cart) {
        return {
            items: [],
            totalItems: 0,
            subtotal: 0
        };
    }

    const validItems = cart.items.filter((item) => item.book !== null);
    if (validItems.length !== cart.items.length) {
        cart.items = validItems.map((item) => ({
            book: item.book._id,
            quantity: item.quantity
        }));
        await cart.save();
    }

    let totalItems = 0;
    let subtotal = 0;

    const formattedItems = validItems.map((item) => {
        const lineTotal = Number((item.book.price * item.quantity).toFixed(2));
        totalItems += item.quantity;
        subtotal += lineTotal;
        return {
            book: item.book,
            quantity: item.quantity,
            lineTotal
        };
    });

    return {
        _id: cart._id,
        items: formattedItems,
        totalItems,
        subtotal: Number(subtotal.toFixed(2))
    };
};

export const getCart = asyncHandler(async (req, res) => {
    const data = await buildCartPayload(req.user._id);
    res.status(200).json({
        success: true,
        data
    });
});

export const addToCart = asyncHandler(async (req, res) => {
    const bookId = req.body?.bookId || req.body?.book;
    const quantity = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);

    if (!bookId || !Number.isInteger(quantity) || quantity < 1) {
        throw new AppError("Valid bookId and integer quantity >= 1 are required", 400);
    }

    const book = await Book.findById(bookId);
    if (!book) {
        throw new AppError("Book not found", 404);
    }

    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
        cart = new Cart({ user: req.user._id, items: [] });
    }

    const existingItem = cart.items.find((item) => item.book.toString() === bookId.toString());
    const desiredQty = (existingItem ? existingItem.quantity : 0) + quantity;

    if (book.stock < desiredQty) {
        throw new AppError(`Insufficient stock for "${book.title}". Available: ${book.stock}`, 400);
    }

    if (existingItem) {
        existingItem.quantity = desiredQty;
    } else {
        cart.items.push({ book: book._id, quantity });
    }

    await cart.save();
    const data = await buildCartPayload(req.user._id);

    res.status(200).json({
        success: true,
        message: "Item added to cart",
        data
    });
});

export const updateCartItem = asyncHandler(async (req, res) => {
    const { bookId } = req.params;
    const quantity = Number(req.body?.quantity);

    if (!Number.isInteger(quantity) || quantity < 0) {
        throw new AppError("Quantity must be an integer >= 0", 400);
    }

    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
        throw new AppError("Cart not found", 404);
    }

    const itemIndex = cart.items.findIndex((item) => item.book.toString() === bookId);
    if (itemIndex === -1) {
        throw new AppError("Item not found in cart", 404);
    }

    if (quantity === 0) {
        cart.items.splice(itemIndex, 1);
    } else {
        const book = await Book.findById(bookId);
        if (!book) {
            throw new AppError("Book not found", 404);
        }
        if (book.stock < quantity) {
            throw new AppError(`Insufficient stock for "${book.title}". Available: ${book.stock}`, 400);
        }
        cart.items[itemIndex].quantity = quantity;
    }

    await cart.save();
    const data = await buildCartPayload(req.user._id);

    res.status(200).json({
        success: true,
        message: "Cart updated successfully",
        data
    });
});

export const removeFromCart = asyncHandler(async (req, res) => {
    const { bookId } = req.params;

    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
        throw new AppError("Cart not found", 404);
    }

    const beforeLen = cart.items.length;
    cart.items = cart.items.filter((item) => item.book.toString() !== bookId);

    if (cart.items.length === beforeLen) {
        throw new AppError("Item not found in cart", 404);
    }

    await cart.save();
    const data = await buildCartPayload(req.user._id);

    res.status(200).json({
        success: true,
        message: "Item removed from cart",
        data
    });
});

export const clearCart = asyncHandler(async (req, res) => {
    await Cart.findOneAndUpdate({ user: req.user._id }, { $set: { items: [] } });

    res.status(200).json({
        success: true,
        message: "Cart cleared successfully",
        data: { items: [], totalItems: 0, subtotal: 0 }
    });
});
