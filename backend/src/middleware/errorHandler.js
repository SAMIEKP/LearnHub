export function notFoundHandler(_request, response) {
  response.status(404).json({
    error: 'Route not found',
  });
}

export function errorHandler(error, _request, response, _next) {
  const statusCode = error.statusCode
    || (error.code === 'LIMIT_FILE_SIZE' ? 413 : null)
    || (error instanceof SyntaxError ? 400 : 500);
  if (statusCode >= 500) console.error(error);
  response.status(statusCode).json({
    error: statusCode < 500 ? error.message : 'Internal server error',
  });
}
