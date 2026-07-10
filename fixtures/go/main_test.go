package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestHealthAndVersion(t *testing.T) {
	tests := []struct {
		path     string
		expected map[string]string
	}{
		{path: "/healthz", expected: map[string]string{"status": "ok"}},
		{path: "/version", expected: map[string]string{"runtime": "go", "version": "go-v1"}},
	}

	for _, test := range tests {
		t.Run(test.path, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodGet, test.path, nil)
			response := httptest.NewRecorder()
			handler().ServeHTTP(response, request)
			if response.Code != http.StatusOK {
				t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
			}
			var actual map[string]string
			if err := json.NewDecoder(response.Body).Decode(&actual); err != nil {
				t.Fatal(err)
			}
			for key, value := range test.expected {
				if actual[key] != value {
					t.Errorf("%s = %q, want %q", key, actual[key], value)
				}
			}
		})
	}
}
