import { DefaultAzureCredential } from "@azure/identity";
import { BlobServiceClient, type ContainerClient } from "@azure/storage-blob";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../db/pool.js";

export const databaseUploads = process.env.DOCUMENT_STORAGE === "postgres";
if (databaseUploads && process.env.AZURE_STORAGE_BLOB_URL?.trim()) {
  throw new Error("Choose a single upload backend.");
}

export const uploadsDirectory =
  process.env.UPLOAD_DIR ?? fileURLToPath(new URL("../../../../storage/uploads/", import.meta.url));

let configuredContainer: ContainerClient | null | undefined;

export function usesRemoteDocumentStorage(): boolean {
  return databaseUploads || Boolean(process.env.AZURE_STORAGE_BLOB_URL?.trim());
}

function getContainer(): ContainerClient | null {
  if (configuredContainer !== undefined) return configuredContainer;
  const endpoint = process.env.AZURE_STORAGE_BLOB_URL?.trim();
  if (!endpoint) {
    configuredContainer = null;
    return null;
  }
  if (new URL(endpoint).protocol !== "https:") throw new Error("AZURE_STORAGE_BLOB_URL must use HTTPS.");
  const containerName = process.env.AZURE_STORAGE_CONTAINER?.trim() || "loan-copilot-documents";
  if (!/^[a-z0-9-]{3,63}$/.test(containerName) || containerName.startsWith("-") || containerName.endsWith("-") || containerName.includes("--")) {
    throw new Error("AZURE_STORAGE_CONTAINER must be a valid lowercase Azure Blob container name.");
  }
  configuredContainer = new BlobServiceClient(endpoint, new DefaultAzureCredential()).getContainerClient(containerName);
  return configuredContainer;
}

export async function storeDocumentFile(filePath: string, storageName: string, contentType: string): Promise<void> {
  const container = getContainer();
  if (!container) return;
  await container.createIfNotExists();
  await container.getBlockBlobClient(storageName).uploadFile(filePath, {
    blobHTTPHeaders: { blobContentType: contentType }
  });
}

export async function readStoredDocument(storageName: string): Promise<Buffer> {
  if (databaseUploads) {
    const result = await pool.query<{file_bytes: Buffer | null}>(
      "SELECT file_bytes FROM case_documents WHERE storage_name = $1", [storageName]
    );
    const bytes = result.rows[0]?.file_bytes;
    if (!bytes) throw new Error("This upload is unavailable in database storage.");
    return bytes;
  }
  const container = getContainer();
  if (!container) return readFile(join(uploadsDirectory, storageName));
  return container.getBlobClient(storageName).downloadToBuffer();
}

export async function removeStoredDocument(storageName: string): Promise<void> {
  if (databaseUploads) return; // The failed insert already rolled back the bytes.
  const container = getContainer();
  if (container) {
    await container.getBlobClient(storageName).deleteIfExists({ deleteSnapshots: "include" });
    return;
  }
  await rm(join(uploadsDirectory, storageName), { force: true });
}

export async function ensureUploadsDirectory() {
  await mkdir(uploadsDirectory, { recursive: true });
}
