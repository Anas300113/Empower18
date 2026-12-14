export async function readJsonResponse(
  response: Response,
  maxBytes?: number
): Promise<unknown> {
  if (maxBytes == null) return response.json();
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new Error("JSON response byte limit must be a positive integer.");
  }

  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`Provider response exceeds ${maxBytes} bytes.`);
  }

  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) {
      throw new Error(`Provider response exceeds ${maxBytes} bytes.`);
    }
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new Error(`Provider response exceeds ${maxBytes} bytes.`);
      }
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(body)) as unknown;
}

export async function readTextExcerpt(
  response: Response,
  maxBytes = 1024
): Promise<string> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new Error("Text excerpt byte limit must be a positive integer.");
  }
  if (!response.body) return "";

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let excerpt = "";
  try {
    while (totalBytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value.subarray(0, maxBytes - totalBytes);
      totalBytes += chunk.byteLength;
      excerpt += decoder.decode(chunk, { stream: true });
      if (chunk.byteLength < value.byteLength) {
        await reader.cancel().catch(() => undefined);
        break;
      }
    }
    if (totalBytes >= maxBytes) await reader.cancel().catch(() => undefined);
    return excerpt + decoder.decode();
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}
