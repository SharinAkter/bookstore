import mongoose from "mongoose";

const bookSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: [true, "Book title is required"],
            trim: true
        },
        author: {
            type: String,
            required: [true, "Author is required"],
            trim: true
        },
        price: {
            type: Number,
            required: [true, "Price is required"],
            min: [0, "Price cannot be negative"]
        },
        description: {
            type: String,
            trim: true,
            default: ""
        },
        category: {
            type: String,
            trim: true,
            default: "General"
        },
        isbn: {
            type: String,
            trim: true,
            default: ""
        },
        stock: {
            type: Number,
            default: 0,
            min: [0, "Stock cannot be negative"]
        },
        cover: {
            type: String,
            trim: true,
            default: "https://placehold.co/300x400?text=Book"
        }
    },
    {
        timestamps: true
    }
);

const Book = mongoose.model("Book", bookSchema);

export default Book;
