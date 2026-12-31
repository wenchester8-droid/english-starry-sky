import { useEffect } from "react";
import { datasetId } from "../lib/recovery";
import { store } from "../store/store";
import { AmbienceController } from "../ui/Ambience";
import { PrimaryApp } from "./PrimaryApp";

export default function PrimaryEntry() {
  useEffect(() => { store.useDataset(datasetId); }, []);
  return <><PrimaryApp /><AmbienceController unlockAll /></>;
}
