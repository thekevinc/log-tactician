/**
 * Logger utility for controlling logging throughout the application
 */
class Logger {
  private debugEnabled: boolean = false;

  /**
   * Enable debug logging
   */
  enableDebug(): void {
    this.debugEnabled = true;
  }

  /**
   * Disable debug logging
   */
  disableDebug(): void {
    this.debugEnabled = false;
  }

  /**
   * Check if debug logging is enabled
   */
  isDebugEnabled(): boolean {
    return this.debugEnabled;
  }

  /**
   * Log debug message only if debug is enabled
   */
  debug(...args: any[]): void {
    if (this.debugEnabled) {
      console.debug(...args);
    }
  }

  /**
   * Log info message (always shown)
   */
  info(...args: any[]): void {
    console.info(...args);
  }

  /**
   * Log error message (always shown)
   */
  error(...args: any[]): void {
    console.error(...args);
  }

  /**
   * Log warning message (always shown)
   */
  warn(...args: any[]): void {
    console.warn(...args);
  }
}

// Export a singleton instance
export const logger = new Logger();

// Export convenience functions for backward compatibility
export const debug = (...args: any[]) => logger.debug(...args);
export const info = (...args: any[]) => logger.info(...args);
export const warn = (...args: any[]) => logger.warn(...args);
export const error = (...args: any[]) => logger.error(...args);
export const isDebugEnabled = () => logger.isDebugEnabled();
export const enableDebug = () => logger.enableDebug();
export const disableDebug = () => logger.disableDebug();
