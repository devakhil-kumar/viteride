import { Request, Response, NextFunction, RequestHandler } from 'express';

export const notFoundHandler: RequestHandler = (_req: Request, res: Response): void => {
  res.status(404).json({ message: 'Route not found' });
};

export const errorHandler = (
  err: Error & { status?: number },
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  console.error(err);
  res.status(err.status ?? 500).json({
    message: err.message || 'Internal server error',
  });
};
