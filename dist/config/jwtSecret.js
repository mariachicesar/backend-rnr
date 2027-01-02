"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readJwtSecret = readJwtSecret;
const MIN_LENGTH = 32;
/**
 * The key that signs login tokens. Anyone who knows it can sign in as an
 * admin, so there is no default: a missing, short or example key is an error.
 */
function readJwtSecret(env = process.env) {
    const secret = env.JWT_SECRET ?? '';
    if (secret.length < MIN_LENGTH || secret.startsWith('your_')) {
        throw new Error(`JWT_SECRET must be a random value of at least ${MIN_LENGTH} characters. ` +
            'Create one with "openssl rand -hex 32" and set it in .env.');
    }
    return secret;
}
//# sourceMappingURL=jwtSecret.js.map