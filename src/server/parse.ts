import { ZodError, type ZodType } from "zod";
import { AppError } from "./errors";

export function parseInput<T>(schema: ZodType<T>, input: unknown): T {
  try {
    return schema.parse(input);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new AppError("VALIDATION_ERROR", "输入校验失败", error.issues);
    }
    throw error;
  }
}
