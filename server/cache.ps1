# Lists the Windows DNS client cache as JSON. Read-only.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$rows = @(Get-DnsClientCache | Select-Object -First 5000 | ForEach-Object {
    [pscustomobject]@{ name = [string]$_.Entry; type = [int]$_.Type; status = [int]$_.Status; ttl = [long]$_.TimeToLive; data = [string]$_.Data }
})
[Console]::Out.Write((ConvertTo-Json -InputObject $rows -Compress))
