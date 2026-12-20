import { DataGrid } from "@serenity-is/corelib";
import "@serenity-is/demo.northwind/dist/index.css";
import "./BasicSamplesLayout.css";

// the grids of the samples save no settings, so that a sample always opens as it is meant to be
DataGrid.defaultPersistenceStorage = null;
