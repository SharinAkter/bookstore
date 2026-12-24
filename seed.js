import mongoose from "mongoose";
import dotenv from "dotenv";
import Book from "./models/Book.js";
import User from "./models/User.js";

dotenv.config();

const sampleBooks = [
    {
        title: "The Great Gatsby",
        author: "F. Scott Fitzgerald",
        price: 12.99,
        description: "A classic American novel set in the Jazz Age.",
        category: "Classic",
        isbn: "9780743273565",
        stock: 15,
        cover: "https://covers.openlibrary.org/b/isbn/9780743273565-L.jpg"
    },
    {
        title: "To Kill a Mockingbird",
        author: "Harper Lee",
        price: 14.99,
        description: "A powerful story about racial injustice and childhood.",
        category: "Classic",
        isbn: "9780060935467",
        stock: 20,
        cover: "https://covers.openlibrary.org/b/isbn/9780060935467-L.jpg"
    },
    {
        title: "1984",
        author: "George Orwell",
        price: 13.50,
        description: "A dystopian novel about totalitarianism.",
        category: "Dystopian",
        isbn: "9780451524935",
        stock: 10,
        cover: "https://covers.openlibrary.org/b/isbn/9780451524935-L.jpg"
    },
    {
        title: "Pride and Prejudice",
        author: "Jane Austen",
        price: 11.99,
        description: "A romantic novel about manners and marriage.",
        category: "Romance",
        isbn: "9780141439518",
        stock: 25,
        cover: "https://covers.openlibrary.org/b/isbn/9780141439518-L.jpg"
    },
    {
        title: "The Catcher in the Rye",
        author: "J.D. Salinger",
        price: 10.99,
        description: "A coming-of-age story about teenage angst.",
        category: "Classic",
        isbn: "9780316769488",
        stock: 18,
        cover: "https://covers.openlibrary.org/b/isbn/9780316769488-L.jpg"
    },
    {
        title: "Atomic Habits",
        author: "James Clear",
        price: 16.99,
        description: "An easy and proven way to build good habits and break bad ones.",
        category: "Self-Help",
        isbn: "9780735211292",
        stock: 30,
        cover: "https://covers.openlibrary.org/b/isbn/9780735211292-L.jpg"
    }
];

const ensureUser = async ({ name, email, password, role }) => {
    const existing = await User.findOne({ email });
    if (!existing) {
        await User.create({ name, email, password, role });
        console.log(`Created ${role} account: ${email}`);
    } else {
        console.log(`Account already exists: ${email}`);
    }
};

const seedDatabase = async () => {
    try {
        const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
        if (!mongoUri) {
            throw new Error("Missing MONGO_URI in .env file");
        }

        await mongoose.connect(mongoUri);
        console.log("Connected to MongoDB");

        await Book.deleteMany({});
        console.log("Cleared existing books");

        await Book.insertMany(sampleBooks);
        console.log(`Inserted ${sampleBooks.length} sample books`);

        await ensureUser({
            name: "Store Admin",
            email: "admin@bookstore.com",
            password: "admin123",
            role: "admin"
        });

        await ensureUser({
            name: "Demo Reader",
            email: "user@bookstore.com",
            password: "user123",
            role: "user"
        });

        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error("Error seeding database:", error.message);
        process.exit(1);
    }
};

seedDatabase();
