const buildResponse = ({ success, message, data = null, meta, errors, code, stack }) => {
  const payload = {
    success,
    message,
    data,
  };

  if (code) {
    payload.code = code;
  }

  if (meta !== undefined && meta !== null) {
    payload.meta = meta;
  }

  if (errors !== undefined && errors !== null) {
    const isEmptyObject =
      typeof errors === 'object' &&
      !Array.isArray(errors) &&
      Object.keys(errors).length === 0;
    if (!isEmptyObject) {
      payload.errors = errors;
    }
  }

  if (stack) {
    payload.stack = stack;
  }

  return payload;
};

exports.successResponse = (res, message, data = null, statusCode = 200, meta = undefined) => {
  return res.status(statusCode).json(
    buildResponse({
      success: true,
      message,
      data,
      meta,
    })
  );
};

exports.errorResponse = (
  res,
  message,
  errors = null,
  statusCode = 500,
  meta = undefined,
  stack = undefined,
  code = undefined
) => {
  return res.status(statusCode).json(
    buildResponse({
      success: false,
      message,
      data: null,
      meta,
      errors,
      code,
      stack,
    })
  );
};
