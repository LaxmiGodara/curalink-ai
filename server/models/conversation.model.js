import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema({
  conversationId: {
    type: String,
    required: true,
    index: true,
  },
  patientName: {
    type: String,
    default: "",
    trim: true,
  },
  disease: {
    type: String,
    required: true,
    trim: true,
  },
  intent: {
    type: String,
    default: "",
    trim: true,
  },
  specificQuery: {
    type: String,
    required: true,
    trim: true,
  },
  location: {
    type: String,
    default: "",
    trim: true,
  },
  query: {
    type: String,
    required: true,
    trim: true,
  },
  response: {
    type: String,
    required: true,
    trim: true,
  },
  references: {
    type: [Object],
    default: [],
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

conversationSchema.index({ conversationId: 1, timestamp: -1 });

const Conversation =
  mongoose.models.Conversation ||
  mongoose.model("Conversation", conversationSchema);

export default Conversation;
