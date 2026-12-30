import { CLOUD_ENV } from "../lib/cloud";

export const LOCAL_GRADING = import.meta.env.VITE_LOCAL_GRADING === "true";
export const AI_GRADING = LOCAL_GRADING || Boolean(CLOUD_ENV);
