// Single source of the app version: the "version" field of package.json.
// Bump it before each release with `npm version patch` (or minor / major).
import { version } from '../../../package.json';

export const APP_VERSION = version;
