import * as forge from "node-forge";

export class SetPIN {
  static xorCharHexStrings(hex0: string, hex1: string, len = 4): string {
    // convert to int
    const i0 = Number.parseInt(hex0, 16);
    const i1 = Number.parseInt(hex1, 16);

    // XOR
    const x = i0 ^ i1;

    // convert back to hex string
    const hex = x.toString(16).toUpperCase();

    // prefix with zero to get to desired length
    return "0".repeat(len - hex.length) + hex;
  }

  static xor16charHexStrings(hex0: string, hex1: string): string {
    // split each string in pieces (to avoid numeric overflow)
    const r0 = SetPIN.xorCharHexStrings(hex0.slice(0, 4), hex1.slice(0, 4));
    const r1 = SetPIN.xorCharHexStrings(hex0.slice(4, 8), hex1.slice(4, 8));
    const r2 = SetPIN.xorCharHexStrings(hex0.slice(8, 12), hex1.slice(8, 12));
    const r3 = SetPIN.xorCharHexStrings(hex0.slice(12, 16), hex1.slice(12, 16));

    // concat results
    return r0 + r1 + r2 + r3;
  }

  static xor32charHexStrings(hex0: string, hex1: string): string {
    // split each string in pieces (to avoid numeric overflow)
    const r0 = SetPIN.xor16charHexStrings(hex0.slice(0, 16), hex1.slice(0, 16));
    const r1 = SetPIN.xor16charHexStrings(hex0.slice(16, 32), hex1.slice(16, 32));

    // concat results
    return r0 + r1;
  }

  static xor48charHexStrings(hex0: string, hex1: string): string {
    // split each string in pieces (to avoid numeric overflow)
    const r0 = SetPIN.xor16charHexStrings(hex0.slice(0, 16), hex1.slice(0, 16));
    const r1 = SetPIN.xor16charHexStrings(hex0.slice(16, 32), hex1.slice(16, 32));
    const r2 = SetPIN.xor16charHexStrings(hex0.slice(32, 48), hex1.slice(32, 48));

    // concat results
    return r0 + r1 + r2;
  }

  static generateWord0(clearPIN: string): string {
    // TODO: zero is first character

    // convert length of PIN to hex and insert
    let word0 = "0" + clearPIN.length.toString(16).toUpperCase();

    // append cleartext PIN value
    word0 += clearPIN;

    // pad right with F until we get to length 16
    word0 += "F".repeat(16 - word0.length);

    return word0;
  }

  static generateWord1(cardReferenceID: string): string {
    let word1: string;

    // drop check digit
    cardReferenceID = cardReferenceID.slice(0, Math.max(0, cardReferenceID.length - 1));
    // take right-most 12 digits
    cardReferenceID = cardReferenceID.slice(-12);

    // zero pad on the left to 16
    // pad-left with zero'
    word1 = "0".repeat(16 - cardReferenceID.length) + cardReferenceID;

    return word1;
  }

  // generates the unencrypted PIN Block corresponding to the given cardReferenceID and PIN
  static generateClearPINBlock(cardReferenceID: string, clearPIN: string): string {
    const w0 = SetPIN.generateWord0(clearPIN);
    const w1 = SetPIN.generateWord1(cardReferenceID);

    return SetPIN.xor16charHexStrings(w0, w1);
  }

  static decryptString(cipherType: string, sessionKey: string, encrypted: string): string {
    const key = forge.util.createBuffer(forge.util.hexToBytes(sessionKey));

    const cipher: forge.cipher.BlockCipher = forge.cipher.createDecipher(cipherType, key);
    cipher.start();
    const bytes = forge.util.hexToBytes(encrypted);
    cipher.update(forge.util.createBuffer(bytes));

    cipher.finish();
    return cipher.output.toHex();
  }

  static encryptString(cipherType: string, sessionKey: string, clearText: string): string {
    // prevent default PKCS7 padding
    const noopPad = function (input, options) {
      return true;
    };

    // https://en.wikipedia.org/wiki/Triple_DES
    const key = forge.util.createBuffer(forge.util.hexToBytes(sessionKey));

    const cipher: forge.cipher.BlockCipher = forge.cipher.createCipher(cipherType, key);
    cipher.start();
    const bytes = Buffer.from(clearText, "hex");
    cipher.update(new forge.util.ByteBuffer(bytes));
    cipher.finish(noopPad);
    return cipher.output.toHex();
  }

  // encrypt using triple DES algorithm with ECB and No-padding
  static generateEncryptedPINBlock(
    sessionKey: string,
    cardReferenceID: string,
    clearPIN: string,
  ): string {
    const clearText = SetPIN.generateClearPINBlock(cardReferenceID, clearPIN);
    const encrypted = SetPIN.encryptString("3DES-ECB", sessionKey, clearText);

    // Standard is to add padding to next boundary - since our text is right to the boundary, the standard is to
    // add another block full of padding. Because our input is always 16 chars, and always Hex we can make assumptions
    // and drop the padding
    //encrypted = encrypted.substr(0, 16)  // nooppad function does this

    return encrypted.toUpperCase();
  }
}
