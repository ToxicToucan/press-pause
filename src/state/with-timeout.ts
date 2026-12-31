/**
 * The answer, or an error when it takes too long, so nothing waits forever for iOS.
 * The log says which part it was. The work itself can't be called off.
 */
export function withTimeout<T>(seconds: number, part: string, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      console.warn(`${part} took longer than ${seconds} seconds.`);
      reject(new Error(`${part} took too long.`));
    }, seconds * 1000);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
