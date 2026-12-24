import Order from "../models/Order.js";
import Book from "../models/Book.js";
import Cart from "../models/Cart.js";
import asyncHandler from "../utils/asyncHandler.js";
import AppError from "../utils/AppError.js";

const restoreOrderStock = async (items) => {
    await Promise.all(
        items.map((item) =>
            Book.findByIdAndUpdate(item.book, { $inc: { stock: item.quantity } })
        )
    );
};

export const createOrder = asyncHandler(async (req, res) => {
    const { items: rawItems, shippingAddress, paymentMethod, fromCart } = req.body || {};

    let sourceItems = rawItems;
    let clearUserCart = false;

    if ((!sourceItems || sourceItems.length === 0) && fromCart !== false) {
        const cart = await Cart.findOne({ user: req.user._id });
        if (cart && cart.items.length > 0) {
            sourceItems = cart.items.map((item) => ({
                book: item.book,
                quantity: item.quantity
            }));
            clearUserCart = true;
        }
    }

    if (!sourceItems || !Array.isArray(sourceItems) || sourceItems.length === 0) {
        throw new AppError("Order items are required", 400);
    }

    if (
        !shippingAddress?.fullName ||
        !shippingAddress?.phone ||
        !shippingAddress?.address ||
        !shippingAddress?.city
    ) {
        throw new AppError("Complete shipping address is required", 400);
    }

    if (paymentMethod && !["COD", "ONLINE"].includes(paymentMethod)) {
        throw new AppError("Invalid payment method", 400);
    }

    // Merge duplicate book IDs so stock checks reflect total requested quantity
    const mergedMap = new Map();
    for (const item of sourceItems) {
        const quantity = Number(item.quantity);
        if (!item.book || !Number.isInteger(quantity) || quantity < 1) {
            throw new AppError("Invalid book or quantity", 400);
        }
        const key = item.book.toString();
        mergedMap.set(key, (mergedMap.get(key) || 0) + quantity);
    }

    let totalPrice = 0;
    const orderItems = [];
    const decremented = [];

    try {
        for (const [bookId, quantity] of mergedMap.entries()) {
            const book = await Book.findById(bookId);
            if (!book) {
                throw new AppError(`Book not found: ${bookId}`, 404);
            }

            const updatedBook = await Book.findOneAndUpdate(
                { _id: book._id, stock: { $gte: quantity } },
                { $inc: { stock: -quantity } },
                { new: true }
            );

            if (!updatedBook) {
                throw new AppError(
                    `Insufficient stock for "${book.title}". Available: ${book.stock}`,
                    400
                );
            }

            decremented.push({ book: book._id, quantity });

            orderItems.push({
                book: book._id,
                title: book.title,
                quantity,
                price: book.price
            });

            totalPrice += book.price * quantity;
        }

        const order = await Order.create({
            user: req.user._id,
            items: orderItems,
            totalPrice: Number(totalPrice.toFixed(2)),
            shippingAddress,
            paymentMethod: paymentMethod || "COD"
        });

        if (clearUserCart || fromCart === true) {
            await Cart.findOneAndUpdate({ user: req.user._id }, { $set: { items: [] } });
        }

        res.status(201).json({
            success: true,
            message: "Order placed successfully",
            order
        });
    } catch (error) {
        if (decremented.length > 0) {
            await restoreOrderStock(decremented);
        }
        throw error;
    }
});

export const getMyOrders = asyncHandler(async (req, res) => {
    const orders = await Order.find({ user: req.user._id })
        .populate("items.book", "title author price cover")
        .sort({ createdAt: -1 });

    res.status(200).json({
        success: true,
        count: orders.length,
        orders
    });
});

export const getOrderById = asyncHandler(async (req, res) => {
    const filter =
        req.user.role === "admin"
            ? { _id: req.params.id }
            : { _id: req.params.id, user: req.user._id };

    const order = await Order.findOne(filter)
        .populate("user", "name email")
        .populate("items.book", "title author price cover");

    if (!order) {
        throw new AppError("Order not found", 404);
    }

    res.status(200).json({
        success: true,
        order
    });
});

export const cancelOrder = asyncHandler(async (req, res) => {
    const filter =
        req.user.role === "admin"
            ? { _id: req.params.id }
            : { _id: req.params.id, user: req.user._id };

    const order = await Order.findOne(filter);

    if (!order) {
        throw new AppError("Order not found", 404);
    }

    if (!["PENDING", "CONFIRMED"].includes(order.orderStatus)) {
        throw new AppError("This order cannot be cancelled", 400);
    }

    order.orderStatus = "CANCELLED";
    order.cancelledAt = new Date();
    await order.save();

    await restoreOrderStock(order.items);

    res.status(200).json({
        success: true,
        message: "Order cancelled successfully",
        order
    });
});

export const getAllOrders = asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.status) {
        filter.orderStatus = req.query.status.toUpperCase();
    }

    const orders = await Order.find(filter)
        .populate("user", "name email")
        .populate("items.book", "title author price cover")
        .sort({ createdAt: -1 });

    const totalRevenue = Number(
        orders
            .filter((o) => o.orderStatus !== "CANCELLED")
            .reduce((sum, o) => sum + o.totalPrice, 0)
            .toFixed(2)
    );

    res.status(200).json({
        success: true,
        count: orders.length,
        totalRevenue,
        orders
    });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
    const { orderStatus, paymentStatus } = req.body || {};

    const allowedStatuses = [
        "PENDING",
        "CONFIRMED",
        "PROCESSING",
        "SHIPPED",
        "DELIVERED",
        "CANCELLED"
    ];

    const allowedPaymentStatuses = ["PENDING", "PAID", "FAILED"];

    if (!orderStatus && !paymentStatus) {
        throw new AppError("Please provide orderStatus or paymentStatus", 400);
    }

    if (orderStatus && !allowedStatuses.includes(orderStatus)) {
        throw new AppError("Invalid order status", 400);
    }

    if (paymentStatus && !allowedPaymentStatuses.includes(paymentStatus)) {
        throw new AppError("Invalid payment status", 400);
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
        throw new AppError("Order not found", 404);
    }

    if (order.orderStatus === "CANCELLED" && orderStatus && orderStatus !== "CANCELLED") {
        throw new AppError("Cannot change status of a cancelled order", 400);
    }

    const wasCancelled = order.orderStatus === "CANCELLED";

    if (orderStatus) {
        order.orderStatus = orderStatus;
        if (orderStatus === "DELIVERED" && !order.deliveredAt) {
            order.deliveredAt = new Date();
        }
        if (orderStatus === "CANCELLED" && !wasCancelled) {
            order.cancelledAt = new Date();
            await restoreOrderStock(order.items);
        }
    }

    if (paymentStatus) {
        order.paymentStatus = paymentStatus;
    }

    await order.save();

    res.status(200).json({
        success: true,
        message: "Order status updated successfully",
        order
    });
});
