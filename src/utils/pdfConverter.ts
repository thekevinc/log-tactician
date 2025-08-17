import { mdToPdf } from 'md-to-pdf';
import { logger } from './logger';

/**
 * Converts markdown content to PDF format
 * @param markdown The markdown content to convert
 * @returns Promise resolving to the PDF buffer
 */
export async function markdownToPdf(markdown: string): Promise<Buffer> {
  try {
    logger.info('Converting markdown to PDF...');

    // Convert markdown directly to PDF
    const pdfBuffer = await mdToPdf(
      { content: markdown },
      {
        launch_options: {
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        },
        // TODO test without this styling
        css: `
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            line-height: 1.6;
            margin: 2cm;
            color: #333;
          }
          h1, h2, h3, h4, h5, h6 {
            color: #2c3e50;
            margin-top: 1.5em;
            margin-bottom: 0.5em;
          }
          h1 { font-size: 2em; border-bottom: 2px solid #3498db; padding-bottom: 0.3em; }
          h2 { font-size: 1.5em; border-bottom: 1px solid #bdc3c7; padding-bottom: 0.2em; }
          h3 { font-size: 1.3em; }
          p { margin-bottom: 1em; }
          ul, ol { margin-bottom: 1em; padding-left: 2em; }
          li { margin-bottom: 0.5em; }
          code { background-color: #f8f9fa; padding: 0.2em 0.4em; border-radius: 3px; font-family: 'Courier New', monospace; }
          pre { background-color: #f8f9fa; padding: 1em; border-radius: 5px; overflow-x: auto; }
          blockquote { border-left: 4px solid #3498db; margin: 1em 0; padding-left: 1em; color: #7f8c8d; }
          a { color: #3498db; text-decoration: none; }
          a:hover { text-decoration: underline; }
          table { border-collapse: collapse; width: 100%; margin: 1em 0; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          th { background-color: #f2f2f2; font-weight: bold; }
        `,
      }
    );

    logger.info(
      `PDF conversion completed successfully. Buffer length: ${pdfBuffer.content?.length}`
    );

    // Validate the buffer
    if (!pdfBuffer.content || pdfBuffer.content.length === 0) {
      throw new Error('PDF conversion returned empty or invalid buffer');
    }

    // Check if it looks like a PDF (should start with %PDF)
    const bufferStart = pdfBuffer.content.toString('utf8', 0, 10);

    if (!bufferStart.startsWith('%PDF')) {
      logger.debug('PDF buffer does not start with %PDF - this might indicate a conversion issue');
    }

    return pdfBuffer.content;
  } catch (error) {
    logger.error('Failed to convert markdown to PDF:', error);
    throw new Error(
      `PDF conversion failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}
