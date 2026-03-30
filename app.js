if(process.env.NODE_ENV != "production"){
    require("dotenv").config()
}

const requiredEnvVars = [
    "ATLASDB_URL",
    "SECRET",
    "CLOUD_NAME",
    "CLOUD_API_KEY",
    "CLOUD_API_SECRET",
];

const missingEnvVars = requiredEnvVars.filter((envVar) => {
    const value = process.env[envVar];
    return typeof value !== "string" || value.trim() === "";
});

if (missingEnvVars.length) {
    console.error(`Missing required environment variables: ${missingEnvVars.join(", ")}`);
    process.exit(1);
}

const express = require("express");
const app = express();
const mongoose = require("mongoose");
const path = require("path");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const ExpressError = require("./utils/ExpressError.js");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const flash = require("connect-flash");
const passport = require("passport");
const LocalStrategy = require("passport-local");
const User = require("./models/user.js");

const listingRouter = require("./routes/listing.js");
const reviewRouter = require("./routes/review.js");
const userRouter = require("./routes/user.js");

const MONGO_URL = "mongodb://127.0.0.1:27017/wanderlust";
const dbUrl = process.env.ATLASDB_URL || MONGO_URL;
const sessionSecret = process.env.SECRET;
const PORT = Number(process.env.PORT) || 8080;
const HOST = "0.0.0.0";

async function connectDB() {
    const url = process.env.NODE_ENV === "production" ? dbUrl : MONGO_URL;
    await mongoose.connect(url, {
        serverSelectionTimeoutMS: 5000,
    });
};

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({extended: true}));
app.use(methodOverride("_method"));
app.engine("ejs", ejsMate);
app.use(express.static(path.join(__dirname, "/public")));

app.get("/", (req, res) => {
    res.redirect("/listings");
});

let isAppConfigured = false;

function configureApp() {
    if (isAppConfigured) {
        return;
    }

    const store = MongoStore.create({
        client: mongoose.connection.getClient(),
        crypto: {
            secret: process.env.SECRET,
        },
        touchAfter: 24 * 3600,
    });

    store.on("error", (err) => {
        console.log("error on MONGO SESSION STORE", err);
    });

    const sessionOptions = {
        store,
        secret: process.env.SECRET,
        resave: false,
        saveUninitialized: true,
        cookie: {
            expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
            maxAge: 7 * 24 * 60 * 60 * 1000,
            httpOnly: true,
        }
    };

    app.use(session(sessionOptions));
    app.use(flash());

    app.use(passport.initialize());
    app.use(passport.session());
    passport.use(new LocalStrategy(User.authenticate()));

    passport.serializeUser(User.serializeUser());
    passport.deserializeUser(User.deserializeUser());

    app.use((req, res, next) => {
        res.locals.success = req.flash("success") || [];
        res.locals.error = req.flash("error") || [];
        res.locals.currUser = req.user || null;
        next();
    });

    // app.get("/demouser", async(req, res) => {
    //     let fakeUser = new User({
    //         email: "student@gmail.com",
    //         username: "delta-student"
    //     });

    //     let registeredUser = await User.register(fakeUser, "helloworld");
    //     res.send(registeredUser);
    // });

    //Middlewares
    app.use("/listings", listingRouter);
    app.use("/listings/:id/reviews", reviewRouter);
    app.use("/", userRouter);

    app.all("*", (req, res, next) => {
        next(new ExpressError(404, "Page not Found"));
    });

    app.use((err, req, res, next) => {
        let {statusCode=500, message="Something went wrong!"} = err;
        res.status(statusCode).render("error.ejs", {message});
        // res.status(statusCode).send(message);
    });

    isAppConfigured = true;
}

async function startServer() {
    try {
        await connectDB();
        console.log("connected to DB");
        configureApp();
        app.listen(PORT, HOST, () => {
            console.log(`server is listening on ${HOST}:${PORT}`);
        });
    } catch (err) {
        console.error("Failed to connect to DB");
        if (err.name === "MongooseServerSelectionError" && !err.message.includes("authentication failed")) {
            console.error("Atlas connection failed. Add this machine's IP to Atlas Network Access or temporarily allow broader access for testing.");
        }
        if ((err.name === "MongoServerError" && err.code === 8000) || err.message.includes("authentication failed")) {
            console.error("Atlas authentication failed. Check the username/password in ATLASDB_URL and confirm the Atlas database user is valid.");
        }
        console.error(err);
        process.exit(1);
    }
}

startServer();
