package br.com.valemorar.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/config")
public class PublicConfigController {

    private final String googleMapsApiKey;

    public PublicConfigController(@Value("${google.maps.api-key:}") String googleMapsApiKey) {
        this.googleMapsApiKey = googleMapsApiKey;
    }

    @GetMapping("/google-maps-key")
    public GoogleMapsKeyResponse googleMapsKey() {
        return new GoogleMapsKeyResponse(googleMapsApiKey);
    }

    public record GoogleMapsKeyResponse(String apiKey) {
    }
}
