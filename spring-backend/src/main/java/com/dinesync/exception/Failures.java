package com.dinesync.exception;

import java.util.Map;
import org.springframework.dao.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice
public class Failures {
    @ExceptionHandler({IllegalArgumentException.class, MethodArgumentNotValidException.class,
        MethodArgumentTypeMismatchException.class, HttpMessageNotReadableException.class})
    ResponseEntity<?> invalid(Exception e) {
        return ResponseEntity.unprocessableEntity().body(Map.of("message",
            e instanceof IllegalArgumentException ? "Check order, allocation or payment details" : "Invalid request"));
    }
    @ExceptionHandler(IllegalStateException.class)
    ResponseEntity<?> conflict(IllegalStateException e) {
        return ResponseEntity.status(409).body(Map.of("message", e.getMessage()));
    }
    @ExceptionHandler(Exception.class)
    ResponseEntity<?> unavailable(Exception e) {
        return ResponseEntity.status(503).body(Map.of("message", "Order service busy. Retry with the same request."));
    }
}
