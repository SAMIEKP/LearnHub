export const readStoredValue = (key, fallback) => {
  try {
    const storedValue = window.localStorage.getItem(key);
    return storedValue ? JSON.parse(storedValue) : fallback;
  } catch (error) {
    return fallback;
  }
};

export const writeStoredValue = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Storage can be unavailable in private browsing or restricted embeds.
  }
};

/**
 * Read a stored list (of ids or items), validating that it parses to an array.
 * @param {string} key - localStorage key to read.
 * @param {unknown[]} fallback - value returned when the key is missing or corrupt.
 * @returns {unknown[]}
 */
export const readIdListFromStorage = (key, fallback = []) => {
  const stored = readStoredValue(key, fallback);
  return Array.isArray(stored) ? stored : fallback;
};

