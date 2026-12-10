package com.dentobee;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Set;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
class ApiConfiguration implements WebMvcConfigurer {
    private static final Set<String> ACCOUNT_WRITES = Set.of("/api/v1/login","/api/v1/register","/api/v1/invite/accept",
        "/api/v1/auth/password/forgot","/api/v1/auth/password/reset","/api/v1/google/registration");
    private final LinkedHashMap<String, AttemptWindow> attempts = new LinkedHashMap<>(16, .75f, true);

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
                throws java.io.IOException {
                response.setHeader("Cache-Control", "no-store");
                if (!request.getMethod().equals("GET") && !request.getMethod().equals("HEAD")
                    && !"DentoBee".equals(request.getHeader("X-DentoBee-Request"))) {
                    response.sendError(403);
                    return false;
                }
                String path = request.getRequestURI().substring(request.getContextPath().length());
                if (request.getMethod().equals("POST") && ACCOUNT_WRITES.contains(path) && limited(request.getRemoteAddr())) {
                    response.setHeader("Retry-After","60");
                    response.sendError(429);
                    return false;
                }
                return true;
            }
        }).addPathPatterns("/api/**");
    }

    private synchronized boolean limited(String address) {
        long now = System.nanoTime();
        AttemptWindow window = attempts.get(address);
        if (window == null || now - window.started >= Duration.ofMinutes(1).toNanos()) {
            if (attempts.size() >= 4096) attempts.pollFirstEntry();
            attempts.put(address, new AttemptWindow(now));
            return false;
        }
        return ++window.count > 30;
    }

    private static final class AttemptWindow {
        private final long started;
        private int count = 1;
        private AttemptWindow(long started) { this.started = started; }
    }
}
