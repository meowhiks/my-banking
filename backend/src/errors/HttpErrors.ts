export class NotFoundError extends Error {
    constructor(message = 'Resource not found') {
        super(message);
        this.name = 'NotFoundError';
    }
}

export class BadRequestError extends Error {
    constructor(message = 'Bad request') {
        super(message);
        this.name = 'BadRequestError';
    }
}

export class ForbiddenError extends Error {
    constructor(message = 'Forbidden') {
        super(message);
        this.name = 'ForbiddenError';
    }
}

export class UnauthorizedError extends Error {
    constructor(message = 'UnauthorizedError') {
        super(message);
        this.name = 'UnauthorizedError';
    }
}

export class ConflictError extends Error {
    constructor(message = 'ConflictError') {
        super(message);
        this.name = 'ConflictError';
    }
}
