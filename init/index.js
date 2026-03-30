require("dotenv").config();
const mongoose = require("mongoose");
const initData = require("./data.js");
const Listing = require("../models/listing.js");

const defaultLocalDbUrl = "mongodb://127.0.0.1:27017/wanderlust";
const seedDbUrl = process.env.SEED_DB_URL || defaultLocalDbUrl;
const allowAtlasSeed = process.env.ALLOW_ATLAS_SEED === "true";
const isAtlasDb = seedDbUrl.includes("mongodb+srv://") || seedDbUrl.includes("mongodb.net");

if (isAtlasDb && !allowAtlasSeed) {
  console.error("Refusing to seed Atlas. Use a local MongoDB URL or set ALLOW_ATLAS_SEED=true only for disposable dev data.");
  process.exit(1);
}

main()
  .then(() => {
    console.log("connected to DB");
  })
  .catch((err) => {
    console.log(err);
  });

async function main() {
  await mongoose.connect(seedDbUrl);
}

const initDB = async () => {
  await Listing.deleteMany({});
  initData.data = initData.data.map((obj) => ({...obj, owner: "6756eb34fd1d8b85e449e576"}));
  await Listing.insertMany(initData.data);
  console.log("data was initialized");
};

initDB();
