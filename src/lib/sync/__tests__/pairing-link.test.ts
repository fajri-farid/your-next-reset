import { describe, expect, it } from "vitest";
import { generateSyncCredentials } from "../crypto";
import {
  buildPairingUrl,
  formatPairingCode,
  parsePairingInput,
} from "../pairing-link";

describe("sync pairing link codec", () => {
  it("builds a URL placing credentials strictly in the #sync= fragment", () => {
    const creds = generateSyncCredentials();
    const url = buildPairingUrl("https://yournextreset.example.com/", creds);

    expect(url).toBe(
      `https://yournextreset.example.com/#sync=${creds.roomId}.${creds.secretKey}`,
    );
    expect(url).not.toContain("?sync=");
  });

  it("parses full URL, hash fragment, and raw pairing code", () => {
    const creds = generateSyncCredentials();
    const fullUrl = buildPairingUrl("https://yournextreset.example.com", creds);
    const code = formatPairingCode(creds);

    expect(parsePairingInput(fullUrl)).toEqual(creds);
    expect(parsePairingInput(`#sync=${code}`)).toEqual(creds);
    expect(parsePairingInput(code)).toEqual(creds);
  });

  it("rejects malformed, oversized, or wrong-length pairing inputs", () => {
    expect(parsePairingInput("")).toBeNull();
    expect(parsePairingInput("not-a-valid-code")).toBeNull();
    expect(parsePairingInput("short.shortkey")).toBeNull();
    expect(parsePairingInput("a".repeat(600))).toBeNull();
    expect(
      parsePairingInput("validRoomId123456.invalid!chars$here_not_base64url_32bytes"),
    ).toBeNull();
  });
});
