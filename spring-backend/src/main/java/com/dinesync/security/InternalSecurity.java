package com.dinesync.security;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
public class InternalSecurity {
    @Bean
    SecurityFilterChain internal(HttpSecurity http, @Value("${dinesync.secret}") String key) throws Exception {
        if (key.length() < 32) throw new IllegalStateException("Set SERVICE_SECRET");
        var expected = ("Bearer " + key).getBytes(StandardCharsets.UTF_8);
        return http.csrf(csrf -> csrf.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .addFilterBefore(new OncePerRequestFilter() {
                protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                                FilterChain chain) throws IOException, ServletException {
                    String provided = request.getHeader("Authorization");
                    if (!request.getRequestURI().equals("/actuator/health") &&
                        (provided == null || !MessageDigest.isEqual(expected, provided.getBytes(StandardCharsets.UTF_8)))) {
                        response.sendError(401);
                        return;
                    }
                    chain.doFilter(request, response);
                }
            }, UsernamePasswordAuthenticationFilter.class)
            .authorizeHttpRequests(r -> r.anyRequest().permitAll()).build();
    }
}
