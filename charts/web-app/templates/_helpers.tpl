{{/* App name: defaults to the release name. */}}
{{- define "web-app.name" -}}
{{- default .Release.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "web-app.image" -}}
{{- if .Values.image.digest -}}
{{ .Values.image.repository }}@{{ .Values.image.digest }}
{{- else -}}
{{ .Values.image.repository }}:{{ .Values.image.tag }}
{{- end -}}
{{- end -}}

{{/* Version label: tag if set, else the short digest. */}}
{{- define "web-app.version" -}}
{{- if .Values.datadog.version -}}{{ .Values.datadog.version }}
{{- else if .Values.image.tag -}}{{ .Values.image.tag }}
{{- else -}}{{ .Values.image.digest | trimPrefix "sha256:" | trunc 12 }}
{{- end -}}
{{- end -}}

{{- define "web-app.selectorLabels" -}}
app.kubernetes.io/name: {{ include "web-app.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "web-app.labels" -}}
{{ include "web-app.selectorLabels" . }}
app.kubernetes.io/version: {{ include "web-app.version" . | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/part-of: launchpad
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
{{- end -}}

{{- define "web-app.datadogLabels" -}}
{{- if .Values.datadog.enabled }}
tags.datadoghq.com/env: {{ default .Release.Namespace .Values.datadog.env | quote }}
tags.datadoghq.com/service: {{ default (include "web-app.name" .) .Values.datadog.service | quote }}
tags.datadoghq.com/version: {{ include "web-app.version" . | quote }}
{{- end }}
{{- end -}}

{{- define "web-app.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{ default (include "web-app.name" .) .Values.serviceAccount.name }}
{{- else -}}
{{ default "default" .Values.serviceAccount.name }}
{{- end -}}
{{- end -}}

{{- define "web-app.probePort" -}}
{{- if gt (int .Values.managementPort) 0 -}}management{{- else -}}http{{- end -}}
{{- end -}}
