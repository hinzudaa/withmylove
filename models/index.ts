import { Schema, model, models } from "mongoose";

const JournalSchema = new Schema({
  date: { type: Date, default: Date.now },
  title: { type: String, required: true },
  content: { type: String, required: true },
  author: { type: String, required: true },
  location: { type: String },
  likes: [{ type: String }],
  dislikes: [{ type: String }],
  history: [{
    title: String,
    content: String,
    editedAt: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

const MoodSchema = new Schema({
  user: { type: String, required: true },
  date: { type: Date, default: Date.now },
  mood: { type: String, required: true },
  label: { type: String, required: true },
  partnerNudged: { type: Boolean, default: false }
}, { timestamps: true });
const MessageSchema = new Schema({
  sender: { type: String, required: true },
  content: { type: String, required: true },
  unlockAt: { type: Date },
  isOpen: { type: Boolean, default: false },
  isScheduled: { type: Boolean, default: false }
}, { timestamps: true });

const ReminderSchema = new Schema({
  title: { type: String, required: true },
  date: { type: Date, required: true },
  type: { type: String, enum: ['anniversary', 'birthday', 'event'], default: 'event' }
}, { timestamps: true });

const UserSchema = new Schema({
  username: { type: String, unique: true, required: true },
  password: { type: String, required: true },
});

const PhotoSchema = new Schema({
  url: { type: String, required: true },
  caption: { type: String },
  uploader: { type: String, required: true },
  date: { type: Date, default: Date.now }
}, { timestamps: true });

const PeriodCycleSchema = new Schema({
  user: { type: String, required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, default: null },
  symptoms: [{
    date: { type: Date, required: true },
    types: [{ type: String }],
    flow: { type: String, enum: ['spotting', 'light', 'medium', 'heavy'] },
    note: { type: String, default: '' }
  }],
  flow: { type: String, enum: ['spotting', 'light', 'medium', 'heavy'], default: 'medium' }
}, { timestamps: true });

const LocationSchema = new Schema({
  user: { type: String, required: true, unique: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  accuracy: { type: Number },
  speed: { type: Number, default: null },
  placeName: { type: String, default: null },
  placeEmoji: { type: String, default: null },
  arrivedAt: { type: Date, default: null },
}, { timestamps: true });

const LocationHistorySchema = new Schema({
  user: { type: String, required: true },
  placeName: { type: String, required: true },
  placeEmoji: { type: String, default: "📍" },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  arrivedAt: { type: Date, required: true },
  leftAt: { type: Date, default: null },
  durationMinutes: { type: Number, default: null },
}, { timestamps: true });

const PlaceSchema = new Schema({
  user: { type: String, required: true },
  name: { type: String, required: true },
  emoji: { type: String, default: "📍" },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  radius: { type: Number, default: 100 },
}, { timestamps: true });

const PushSubSchema = new Schema({
  user: { type: String, required: true, unique: true },
  subscription: { type: Object, required: true },
}, { timestamps: true });

const MovieSchema = new Schema({
  title: { type: String, required: true },
  addedBy: { type: String, required: true },
  watched: { type: Boolean, default: false },
  watchedAt: { type: Date, default: null },
  ratings: {
    tushig: { type: Number, min: 0, max: 10, default: null },
    anujin: { type: Number, min: 0, max: 10, default: null },
  },
  note: { type: String, default: "" },
}, { timestamps: true });

// Force remove models if they exist to refresh schema in development
if (models.Journal) delete models.Journal;
if (models.Mood) delete models.Mood;
if (models.Photo) delete models.Photo;
if (models.PeriodCycle) delete models.PeriodCycle;
if (models.Location) delete models.Location;
if (models.LocationHistory) delete models.LocationHistory;
if (models.Place) delete models.Place;
if (models.PushSub) delete models.PushSub;
if (models.Movie) delete models.Movie;

export const Journal = models.Journal || model("Journal", JournalSchema);
export const Mood = model("Mood", MoodSchema);
export const Message = models.Message || model("Message", MessageSchema);
export const Reminder = models.Reminder || model("Reminder", ReminderSchema);
export const User = models.User || model("User", UserSchema);
export const Photo = model("Photo", PhotoSchema);
export const PeriodCycle = model("PeriodCycle", PeriodCycleSchema);
export const Location = model("Location", LocationSchema);
export const LocationHistory = model("LocationHistory", LocationHistorySchema);
export const Place = model("Place", PlaceSchema);
export const PushSub = model("PushSub", PushSubSchema);
export const Movie = model("Movie", MovieSchema);
