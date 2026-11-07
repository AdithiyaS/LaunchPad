package dev.launchpad.readiness.web;

import dev.launchpad.readiness.app.ApplicationService.AppNotFoundException;
import dev.launchpad.readiness.app.ApplicationService.NameMismatchException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Maps domain errors to RFC 9457 problem details. Framework errors (validation, unreadable JSON,
 * method not allowed) are handled by the base class in the same format.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    @ExceptionHandler(AppNotFoundException.class)
    ProblemDetail notFound(AppNotFoundException e) {
        return problem(HttpStatus.NOT_FOUND, "Application not found", e.getMessage());
    }

    @ExceptionHandler(NameMismatchException.class)
    ProblemDetail nameMismatch(NameMismatchException e) {
        return problem(HttpStatus.BAD_REQUEST, "Name mismatch", e.getMessage());
    }

    @ExceptionHandler({DataIntegrityViolationException.class, OptimisticLockingFailureException.class})
    ProblemDetail conflict(RuntimeException e) {
        return problem(HttpStatus.CONFLICT, "Concurrent update", "The application was updated by another request. Retry the publish.");
    }

    @ExceptionHandler(jakarta.validation.ConstraintViolationException.class)
    ProblemDetail constraint(jakarta.validation.ConstraintViolationException e) {
        return problem(HttpStatus.BAD_REQUEST, "Invalid request", e.getMessage());
    }

    private static ProblemDetail problem(HttpStatus status, String title, String detail) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(status, detail);
        pd.setTitle(title);
        return pd;
    }
}
