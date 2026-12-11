import mongoose from "mongoose";
import validator from "validator";

interface IUser {
  _id: string;
  name: string;
  email: string;
  photo: string;
  role: "admin" | "user";
  gender?: "male" | "female";
  dob?: Date;
  createdAt: Date;
  updatedAt: Date;
  // virtual attribute
  age?: number;
}

const userSchema = new mongoose.Schema<IUser>(
  {
    _id: { type: String, required: [true, "Please enter ID"] },
    name: { type: String, required: [true, "Please enter name"] },
    email: {
      type: String,
      unique: [true, "Email already exists"],
      required: [true, "Please enter email"],
      validate: validator.default.isEmail,
    },
    photo: { type: String, required: [true, "Please add photo"] },
    role: { type: String, enum: ["admin", "user"], default: "user" },
    gender: {
      type: String,
      enum: ["male", "female"],
    },
    dob: { type: Date },
  },
  {
    timestamps: true,
  },
);

userSchema.virtual("age").get(function () {
  if (!this.dob) return undefined;

  const today = new Date();
  const dob = this.dob;
  let age = today.getFullYear() - dob.getFullYear();

  if (
    today.getMonth() < dob.getMonth() ||
    (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate())
  ) {
    age--;
  }

  return age;
});

export const users = mongoose.model<IUser>("user", userSchema);
