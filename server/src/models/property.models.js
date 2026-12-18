import mongoose from "mongoose";

const propertySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  location: { type: String, required: true, trim: true },
  furnishing: { type: String, enum: ["furnished", "semi-furnished", "unfurnished"], default: "unfurnished" },
  apartment_type: { type: String },
  water_supply: { type: String },
  floor: { type: Number },
  gate_security: { type: Boolean, default: false },
  bathroom: { type: Number },
  preferred_tenant: { type: String },
  parking: { type: String },
  rent: { type: Number, required: true },
  deposit: { type: Number, default: 0 },
  contactPhone: { type: String, required: true, trim: true },
  madeby: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", required: true },
}, { timestamps: true });

propertySchema.index({ location: 1, rent: 1 });

export const Property = mongoose.models.Property || mongoose.model("Property", propertySchema);
